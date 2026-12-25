import threading
import webbrowser
import httpx
import uvicorn
from server import app

url="http://127.0.0.1:8765/"
try:
    response=httpx.get(url+"api/library",headers={"X-Tiyu":"local"},trust_env=False,timeout=2)
except httpx.HTTPError:
    threading.Timer(1,webbrowser.open,args=[url]).start()
    uvicorn.run(app,host="127.0.0.1",port=8765)
else:
    if response.status_code==200 and "banks" in response.json():
        webbrowser.open(url)
    else:
        raise RuntimeError("Port 8765 in use")

