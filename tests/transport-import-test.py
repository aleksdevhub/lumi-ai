from datetime import date
import io
import json
from pathlib import Path
import runpy
import tempfile
import unittest
from zipfile import ZipFile

functions = runpy.run_path(str(Path(__file__).parent.parent / "scripts/import-transport-gtfs.py"))
DAY = date(2026,12,3)
META = {"id":"fixture","timezone":"Europe/Moscow"}
DATA = {
    "agency.txt":"agency_id,agency_timezone\nexample,Europe/Moscow\n",
    "calendar.txt": "service_id,monday,tuesday,wednesday,thursday,friday,saturday,sunday,start_date,end_date\n"
                    "regular,1,1,1,1,1,1,1,20261101,20261231\n",
    "calendar_dates.txt": "service_id,date,exception_type\nregular,20261204,2\nspecial,20261204,1\n",
    "routes.txt":"route_id,route_type,route_short_name,route_long_name\nr,3,111,Музей\nrail,2,111,Поезд\n",
    "trips.txt":"route_id,service_id,trip_id,trip_headsign,direction_id\n"
                "r,regular,b,Музей,0\nr,special,c,Музей,0\nr,regular,f,Музей,0\nrail,regular,rail,Вокзал,0\n",
    "stops.txt":"stop_id,stop_name\ns,Площадь\nb,Клуб\nf,Музей\n",
    "frequencies.txt":"trip_id,start_time,end_time,headway_secs,exact_times\nf,00:00:00,01:00:00,300,0\n",
    "stop_times.txt":"trip_id,stop_id,departure_time,pickup_type,stop_sequence\n"
                    "b,s,25:10:00,0,1\nb,b,21:10:00,1,2\nb,f,26:10:00,0,3\n"
                    "c,s,12:10:00,0,1\nc,f,13:10:00,0,2\n"
                    "f,s,00:00:00,0,1\nf,f,00:03:00,0,2\n"
                    "rail,s,10:00:00,0,1\nrail,f,11:00:00,0,2\n",
}


def fixture(changes=None):
    data = io.BytesIO()
    with ZipFile(data,"w") as archive:
        for name,value in {**DATA,**(changes or {})}.items():
            archive.writestr(name,value)
    data.seek(0)
    return ZipFile(data)


class TransportImportTests(unittest.TestCase):
    def test_calendar_exceptions_rollover_bus_only_and_embarkment(self):
        with fixture() as archive, tempfile.TemporaryDirectory() as tmp:
            out = Path(tmp)
            entry,count = functions["compile_bundle"](archive,META,DAY,out)
            self.assertEqual(count,1)
            rows = json.loads((out/"routes.json").read_text())
            self.assertEqual([x["number"] for x in rows],["111"])
            self.assertEqual(entry["through"],"2026-12-04")
            path = rows[0]["id"].split(":")[1]
            data = json.loads((out/(path+".json")).read_text())
            self.assertEqual(len(data["stops"]),1)
            direction = data["stops"][0]["directions"][0]
            self.assertEqual(direction["name"],"Музей")
            self.assertEqual(direction["times"], [
                "2026-12-03T01:10:00","2026-12-04T01:10:00","2026-12-04T12:10:00",
            ])

    def test_expired_calendar_is_rejected(self):
        dates = "service_id,date,exception_type\nspecial,20241101,1\n"
        cal = DATA["calendar.txt"].replace("20261101,20261231","20241101,20241231")
        with fixture({"calendar_dates.txt":dates,"calendar.txt":cal}) as archive, tempfile.TemporaryDirectory() as tmp:
            with self.assertRaisesRegex(ValueError,"No current dated"):
                functions["compile_bundle"](archive,META,DAY,Path(tmp))


if __name__=="__main__":
    unittest.main()
