"""Drive the visible, Chinese-language A-shop Symphony creation form on X11."""
import hashlib
import io
import json
import os
import re
import shutil
import subprocess
import sys
import time
from pathlib import Path
from PIL import ImageGrab

def run(*args, data=None):
    return subprocess.run(args, input=data, capture_output=True, check=True, timeout=8).stdout.decode().strip()

def x(*args):
    return run("xdotool", *map(str, args))

def check(condition):
    if not condition:
        raise RuntimeError("Desktop does not match the verified Symphony form")

def window():
    win = x("getactivewindow")
    if x("getwindowname", win) != os.environ["TK_DESKTOP_SHOP_TITLE"]:
        raise SystemExit(22)
    geom = dict(line.split("=", 1) for line in x("getwindowgeometry", "--shell", win).splitlines())
    check(geom["WIDTH"] == "1050" and geom["HEIGHT"] == "780")
    return int(geom["X"]) - 85, int(geom["Y"])

def click(xpos, ypos):
    dx, dy = window()
    x("mousemove", xpos + dx, ypos + dy, "click", 1)
    time.sleep(.35)

def region(box):
    dx, dy = window()
    a,b,c,d = box
    return ImageGrab.grab(xdisplay=os.environ["DISPLAY"]).crop((a+dx,b+dy,c+dx,d+dy))

def read(box, lang="eng+chi_sim"):
    im = region(box)
    stream = io.BytesIO()
    im.resize((im.width*3, im.height*3)).save(stream, "PNG")
    return run("tesseract", "stdin", "stdout", "-l", lang, "--psm", "7", data=stream.getvalue())

def paste(text):
    subprocess.run(["xclip","-selection","clipboard","-in"],input=text.encode(),stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,check=True,timeout=4)
    x("key","ctrl+v")

def address():
    window()
    x("key","ctrl+l","sleep",.25,"key","ctrl+c")
    time.sleep(.2)
    url = run("xclip","-selection","clipboard","-o")
    x("key","Escape")
    return url

CREATE_URL = "https://ads.tiktok.com/creative/creativestudio/image-to-video"

def task_url(task):
    return CREATE_URL+"#studio-"+task["job"]

def focus_task(task):
    if not task.get("isolatedTab"):
        return
    target=task_url(task)
    for _ in range(32):
        if address()==target:
            return
        x("key","ctrl+shift+Tab","sleep",.15)
    raise RuntimeError("Cannot find this task's Symphony tab")

def require_page(preview=False):
    url=address()
    if any(part in url.lower() for part in ("/login","/passport","/verify","/captcha")):
        raise SystemExit(22)
    check(url.split("#")[0].split("?")[0] == CREATE_URL)
    check("Symphony Creative Studio" in read((104,132,461,175)) or (preview and "视频预览" in read((140,180,223,214)).replace(" ","")))

def duration_box(name):
    left={"Video 1.5 Pro":505,"Dreamina Seedance 2.0 Mini":596,"Dreamina Seedance 2.0":565}[name]
    return (left,713,left+49,741)

def prepare(task):
    require_page()
    check("参考图转视频" in read((265,710,370,745)).replace(" ",""))
    check("广告构想" in read((263,624,807,656)).replace(" ",""))
    # Existing media or a draft belongs to the operator. Never clear it.
    check(region((340,568,387,612)).convert("L").getextrema()[0] > 240)
    files = task["files"]
    check(len(files)==1 and task["preferences"]["count"]==1 and task["prompt"].strip())
    check(task["preferences"]["duration"]==5 and task["preferences"]["ratio"]=="9:16"
          and task["preferences"]["resolution"]=="720p" and task["preferences"]["audio"] is True)
    name = task["model"]
    choices = {"Dreamina Seedance 2.0":464, "Dreamina Seedance 2.0 Mini":619, "Video 1.5 Pro":698}
    check(name in choices)
    current = read((383,711,592,744))
    if name not in current or ("Mini" in current) != ("Mini" in name):
        click(480,727)
        y = choices[name]
        check(name in read((392,y-15,639,y+15)))
        click(503,y)
    check(name in read((383,711,592,744)))
    check(re.search(r"5\s*s",read(duration_box(name)), re.I))
    click(298,592)
    check("上传媒体文件" in read((299,276,389,309)).replace(" ",""))
    click(345,294)
    check(x("getactivewindow","getwindowname") == "Open Files")
    x("key","ctrl+l")
    source=Path(files[0]).resolve(strict=True)
    transfer=os.environ.get("TK_DESKTOP_TRANSFER_DIR")
    if transfer:
        staged=Path(transfer).resolve(strict=True)/("symphony-"+task["job"]+source.suffix)
        if staged.exists():
            check(staged.is_file() and not staged.is_symlink() and hashlib.sha256(staged.read_bytes()).digest()==hashlib.sha256(source.read_bytes()).digest())
        else:
            with staged.open("xb") as dst, source.open("rb") as src:
                shutil.copyfileobj(src,dst)
        source=staged
    paste(str(source))
    x("key","Return")
    for _ in range(40):
        time.sleep(.5)
        if x("getactivewindow","getwindowname")==os.environ["TK_DESKTOP_SHOP_TITLE"] and region((342,568,387,612)).convert("L").getextrema()[0]<90:
            break
    else:
        raise RuntimeError("Upload not confirmed")
    click(420,641)
    paste(task["prompt"])
    x("key","ctrl+a","ctrl+c")
    time.sleep(.2)
    check(run("xclip","-selection","clipboard","-o").split()==task["prompt"].split())
    x("key","Right")
    print("Visible form prepared")

def mouse(xpos, ypos):
    dx, dy = window()
    x("mousemove", xpos + dx, ypos + dy)

def copied_text(xpos, ypos):
    # Clear stale clipboard ownership before requesting the text of a visible element.
    subprocess.run(["xclip","-selection","clipboard","-in"],input=b"",stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,check=True)
    mouse(xpos,ypos)
    x("click","--repeat",3,"--delay",80,1,"key","ctrl+c")
    time.sleep(.25)
    return run("xclip","-selection","clipboard","-o")

def result_row(task):
    box=(780,370,995,401)
    if task["model"] not in read(box):
        # Normalize the history scroll position, then reveal the card heading.
        mouse(805,330)
        x("click","--repeat",12,"--delay",40,5)
        time.sleep(.5)
        x("click","--repeat",3,"--delay",100,4)
        time.sleep(.5)
    check(task["model"] in read(box))
    check(copied_text(435,386).split()==task["prompt"].split())

def observe(task):
    require_page()
    result_row(task)
    percent=read((608,570,680,617))
    hint=read((552,619,734,668)).replace(" ","")
    if re.search(r"\d{1,3}\s*%",percent) or "后再来" in hint or "minutes" in hint.lower():
        return {"pending":True}
    click(640,535)
    for _ in range(8):
        time.sleep(.4)
        if "视频预览" in read((140,180,223,214),"chi_sim").replace(" ",""):break
    else:raise RuntimeError("Video preview did not open")
    title=copied_text(694,293)
    check(0<len(title)<160 and "\n" not in title)
    return {"title":title}

def save_result(task, title):
    require_page(preview=True)
    if "视频预览" not in read((140,180,223,214)).replace(" ",""):
        check(observe(task).get("title")==title)
    check(copied_text(694,293)==title)
    check("下载" in read((882,663,922,690),"chi_sim").replace(" ",""))
    target=Path(os.environ["TK_DESKTOP_TRANSFER_DIR"]).resolve(strict=True)/("symphony-"+task["job"]+".mp4")
    check(not target.exists())
    click(884,678)
    for _ in range(20):
        time.sleep(.25)
        if x("getactivewindow","getwindowname") in ("Save File","Save As","保存文件"):break
    else:raise RuntimeError("Save dialog not confirmed")
    x("key","ctrl+a")
    paste(str(target))
    x("key","Return")
    for _ in range(80):
        time.sleep(.5)
        if target.is_file() and target.stat().st_size>1024 and not Path(str(target)+".crdownload").exists():
            return {"file":str(target)}
    raise RuntimeError("Export file not confirmed")

if __name__ == "__main__":
    if sys.argv[1] not in ("check","open"):
        focus_task(json.loads(Path(sys.argv[2]).read_text()))
    if sys.argv[1] == "check":
        require_page(preview=True)
    elif sys.argv[1] == "open":
        task=json.loads(Path(sys.argv[2]).read_text())
        window()
        x("key","ctrl+t","sleep",.6,"key","ctrl+l")
        x("type",task_url(task) if task.get("isolatedTab") else CREATE_URL)
        x("key","Return")
        for _ in range(20):
            time.sleep(1)
            if "广告构想" in read((263,624,807,656)).replace(" ",""):break
        require_page()
    elif sys.argv[1] == "prepare":
        prepare(json.loads(Path(sys.argv[2]).read_text()))
    elif sys.argv[1] in ("submit","preflight"):
        task=json.loads(Path(sys.argv[2]).read_text())
        require_page()
        check(task["model"] in ("Video 1.5 Pro","Dreamina Seedance 2.0 Mini") and task["model"] in read((383,711,592,744)))
        check(re.search(r"5\s*s",read(duration_box(task["model"])),re.I))
        price_box=(954,718,970,738) if task["model"]=="Video 1.5 Pro" else (949,718,968,738)
        price="5" if task["model"]=="Video 1.5 Pro" else "10"
        check(re.findall(r"\d+",read(price_box,"eng"))==[price])
        pixel=region((1002,718,1022,738)).getpixel((3,6))
        check(pixel[1]>100 and pixel[0]<80)
        click(420,645)
        x("key","ctrl+a","ctrl+c");time.sleep(.3)
        check(run("xclip","-selection","clipboard","-o").split()==task["prompt"].split())
        x("key","Right")
        check("图片1" in read((345,596,387,620),"chi_sim").replace(" ",""))
        if sys.argv[1]=="submit":
            click(1012,727)
    elif sys.argv[1] in ("row","observe","save"):
        t=json.loads(Path(sys.argv[2]).read_text())
        if sys.argv[1]=="row":
            require_page()
            result_row(t)
        elif sys.argv[1]=="observe":
            print(json.dumps(observe(t)))
        else:
            print(json.dumps(save_result(t,sys.argv[3])))
    else:
        raise SystemExit("Expected check or prepare")
