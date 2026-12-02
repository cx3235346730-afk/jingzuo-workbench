"""Drive a native Symphony video batch through the visible A-shop canvas."""
import json
import io
import os
import re
import runpy
import shutil
import subprocess
import sys
import time
from pathlib import Path
from urllib.parse import parse_qs, urlsplit
from PIL import Image

ui = runpy.run_path(str(Path(__file__).with_name("desktop-form.py")))
click, x, read, region = (ui[k] for k in ("click", "x", "read", "region"))
address, window, paste, mouse = (ui[k] for k in ("address", "window", "paste", "mouse"))
BASE = "https://ads.tiktok.com/creative/creativestudio/canvas"
# Model row, preferences popover left edge, price per second (A shop).
MODELS = {"Video 1.5 Pro": (529, 545, 1), "Dreamina Seedance 2.0 Mini": (455, 635, 2),
          "Dreamina Seedance 2.0": (307, 607, 5)}


def require(condition, message):
    if not condition:
        raise RuntimeError(message)


def wait(check, message, seconds=30):
    end = time.monotonic() + seconds
    while time.monotonic() < end:
        if check():
            return
        time.sleep(.6)
    raise RuntimeError(message)


def text(box, lang="chi_sim"):
    return read(box, lang).replace(" ", "")


def project_id(url):
    path, _, query = url.partition("?")
    value = parse_qs(query).get("projectId", [""])[0]
    return value if path == BASE and re.fullmatch(r"\d{12,24}", value) else None


def address():
    # The shop browser can ignore Ctrl+L, leaving an unrelated clipboard value.
    subprocess.run(["xclip","-selection","clipboard","-in"],input=b"unread",
                   stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,check=True,timeout=4)
    click(675,62)
    x("key","ctrl+a","ctrl+c","sleep",.25)
    value=ui["run"]("xclip","-selection","clipboard","-o")
    x("key","Escape")
    return value


def select_project():
    for _ in range(32):
        current = address()
        if any(token in urlsplit(current).path.lower() for token in ("/login","/verify","/captcha","/passport")) and current.startswith("https://ads.tiktok.com/"):
            raise SystemExit(22)
        if project_id(current) == saved_id():
            return
        x("key", "ctrl+shift+Tab", "sleep", .45)
    raise RuntimeError("Cannot locate the saved project tab")


def saved_id():
    value = project_id(receipt.read_text().strip())
    require(value, "Missing project identifier")
    return value


def pan(delta):
    dx, dy = window()
    x("mousemove", 988+dx, 430+dy, "keydown", "space", "sleep", .12, "mousedown", 1,
      "sleep", .14, "mousemove", 988+dx, 430+dy+delta, "sleep", .22, "mouseup", 1, "keyup", "space", "sleep", .28)


def composer_top():
    mouse(975,465)
    time.sleep(.85)
    # The prompt card has a 190 px white surface, independent of canvas zoom.
    im = region((911, 186, 912, 775)).convert("RGB")
    start = None
    for y in range(im.height+1):
        if y < im.height and im.getpixel((0,y)) == (255,255,255):
            if start is None:
                start = y
        elif start is not None:
            if 130 < y-start <= 196:
                return start+185
            start = None
    raise RuntimeError("Prompt panel not visible")


def align(top):
    delta = round(top-composer_top())
    if abs(delta)>2:
        require(abs(delta)<=340, "Unexpected canvas position")
        pan(delta)
    require(abs(composer_top()-top)<=3, "Prompt panel alignment failed")


def zoom():
    match = re.search(r"(\d{2,3})\s*%", read((315,717,359,750),"eng"))
    require(match, "Canvas zoom not legible")
    return int(match.group(1))


def prompt(verify=False):
    click(440,527)
    if not verify:
        x("key","ctrl+a")
        paste(task["prompt"])
        time.sleep(.7)
    subprocess.run(["xclip","-selection","clipboard","-in"], input=b"", stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, check=True)
    x("key","ctrl+a","sleep",.12,"key","ctrl+c")
    time.sleep(.25)
    require(ui["run"]("xclip","-selection","clipboard","-o").split()==task["prompt"].split(), "Prompt mismatch")
    x("key","Right")


def configure():
    row, left, _ = MODELS[model]
    click(512,611)
    require(model.replace(" ","") in text((435,row-15,681,row+14),"eng"), "Model choice missing")
    click(502,row)
    click(left+22,611)
    quantity_y = 348 if pro else 338
    require("视频数量" in text((left+29,quantity_y-16,left+115,quantity_y+16)), "Quantity controls missing")
    click(left+273+41*(count-1),quantity_y)
    if pro:
        click(left+357,388)
        require("10s" in text((left+279,450,left+324,478),"eng").lower() or
                "12s" in text((left+279,488,left+324,516),"eng").lower(), "Duration menu missing")
        click(left+302,425)
    else:
        click(left+312,381)
        x("key","ctrl+a","type",str(duration))
        x("key","Return")
    click(438,525)


def preflight():
    # Recheck rendering before the single paid click.
    for attempt in range(4):
        try:
            check_form()
            return
        except RuntimeError:
            if attempt == 3:
                raise
            time.sleep(1 + attempt)


def check_form():
    _,left,price = MODELS[model]
    require(model.replace(" ","") == text((431,597,left-29,625),"eng"), "Selected model mismatch")
    require(str(duration)+"s" in text((left+4,597,left+(33 if duration>9 else 26),623),"eng").lower(), "Duration mismatch")
    expected = count*duration*price
    price_left={1:840, 2:832, 3:826}[len(str(expected))]
    require(re.findall(r"\d+",read((price_left,597,855,623),"eng")) == [str(expected)], "Credit quote mismatch")
    require(any("1" in text(box) for box in ((369,481,410,503),(373,482,408,501)))
            and region((371,461,409,484)).convert("L").getextrema()[0] < 230, "Reference thumbnail missing")
    prompt(verify=True)
    color=region((888,600,908,620)).getpixel((4,6))
    require(color[1]>100 and color[0]<90, "Generate button disabled")


def prepare():
    if receipt.exists():
        select_project()
        align(445)
        preflight()
        return
    window()
    x("key","ctrl+t","sleep",1.5)
    wait(lambda:address().startswith(("chrome-extension://","chrome://newtab")), "Unexpected new tab",10)
    click(675,62)
    x("key","ctrl+a")
    paste(BASE)
    x("key","Return")
    wait(lambda:address().split("?")[0]==BASE, "Canvas navigation did not finish",35)
    wait(lambda: "画布" in text((235,525,361,556)), "Canvas landing missing",50)
    require(address().split("?")[0]==BASE,"Wrong canvas page")
    click(345,447)
    click(215,268)
    wait(lambda:"视频" in text((302,361,355,392)), "Add video menu missing")
    click(315,376)
    wait(lambda:zoom()>0,"Zoom missing")
    for _ in range(8):
        level=zoom()
        if 40<=level<=58:
            break
        click(302 if level>58 else 369,733)
    require(40<=zoom()<=58, "Unexpected zoom")
    align(445)
    click(334,481)
    wait(lambda:"上传" in text((348,518,400,552)), "Upload menu missing")
    click(362,535)
    wait(lambda:x("getactivewindow","getwindowname")=="Open Files", "File picker missing")
    original=Path(task["files"][0]).resolve(strict=True)
    dest=Path(os.environ["TK_DESKTOP_TRANSFER_DIR"])/("canvas-"+task["job"]+original.suffix)
    if not dest.exists():
        with dest.open("xb") as out, original.open("rb") as inp:
            shutil.copyfileobj(inp,out)
    require(not dest.is_symlink() and dest.read_bytes()==original.read_bytes(), "Staged file mismatch")
    x("key","ctrl+l")
    paste(str(dest))
    x("key","Return")
    wait(lambda:x("getactivewindow","getwindowname")==os.environ["TK_DESKTOP_SHOP_TITLE"] and
         region((372,482,408,500)).convert("L").getextrema()[0]<120, "Thumbnail missing")
    prompt()
    configure()
    # Symphony can assign its persistent project URL after the form is already editable.
    def connected():
        return region((888,600,908,620)).getpixel((4,6))[0]<90
    wait(connected, "Platform did not connect the draft",180)
    url=address()
    require(project_id(url), "Project did not get a stable ID")
    preflight()
    receipt.with_name("submit-protocol.json").write_text(json.dumps({"job":task["job"],"project":project_id(url)}))
    receipt.write_text(url)


def result_layout():
    # A centred 9:16 video node is 288 x 512 canvas units. Keep its toolbar visible.
    level=zoom()/100
    align(round(270+512*level+17))
    approximate=round(composer_top()-17-512*level)
    # The displayed zoom is rounded, and OCR can confuse 53% with 55%.
    # Locate the actual selected card edge before choosing a result or export.
    band=region((584,approximate-16,637,approximate+17)).convert("RGB")
    def edge(pixel):
        return max(pixel)-min(pixel)>10 or min(pixel)<180
    top=next((approximate-16+y for y in range(band.height)
              if sum(edge(band.getpixel((xx,y))) for xx in (4,15,26,37,48))>=4),None)
    require(top is not None,"Cannot locate selected video border")
    expected=round(610+144*level)
    strip=region((expected-12,top+113,expected+13,top+128)).convert("RGB")
    def colored_column(col):
        return sum(edge(strip.getpixel((col,y))) for y in range(strip.height))>10
    right=next((expected-12+j+1 for j in range(strip.width-2)
                if colored_column(j) and not colored_column(j+1) and not colored_column(j+2)),None)
    require(right is not None,"Cannot locate selected video width")
    return right,top


def panel_visible(right,top):
    label=text((right+9,top+4,right+73,top+34))
    return str(count) in label and "个" in label


def open_panel(right,top):
    if not panel_visible(right,top):
        click(right-29,top+20)
    wait(lambda:panel_visible(right,top), "Batch size not confirmed",5)


def choose(index,right,top):
    open_panel(right,top)
    level=(right-610)/144
    left=right+round((25+136*index)*level)
    click(left+round(55*level),top+round(120*level))
    mouse(973,473)
    # A selected variant has a solid dark outline on the side of its square thumbnail.
    border=region((left-4,top+63,left+4,top+78)).convert("L")
    require(any(sum(border.getpixel((col,y))<100 for y in range(border.height))>=12
                for col in range(border.width)), "Selected result slot not confirmed")


def can_download(top):
    mouse(970,460)
    icon=region((754,top-50,772,top-34)).convert("L")
    return icon.getextrema()[0]<130


def progress_visible(center):
    # Symphony draws tiny white progress text on an animated pastel gradient.
    crop=region((578,center-48,641,center+24)).convert("RGB")
    mask=Image.new("L",crop.size)
    mask.putdata([0 if min(pixel)>220 else 255 for pixel in crop.getdata()])
    ink=mask.point(lambda p:255-p)
    start=None
    for y in range(mask.height+1):
        occupied=y<mask.height and ink.crop((0,y,mask.width,y+1)).getbbox()
        if occupied and start is None:
            start=y
        if occupied or start is None:
            continue
        line=ink.crop((0,start,mask.width,y)).getbbox()
        glyphs=mask.crop((line[0],start,line[2],y))
        start=None
        if not (3<=glyphs.height<=16 and 7<=glyphs.width<=40):
            continue
        padded=Image.new("L",(glyphs.width+10,glyphs.height+8),255)
        padded.paste(glyphs,(5,4))
        encoded=io.BytesIO()
        padded.resize((padded.width*6,padded.height*6)).save(encoded,"PNG")
        value=ui["run"]("tesseract","stdin","stdout","-l","eng","--psm","7",
                        "-c","tessedit_char_whitelist=0123456789%",data=encoded.getvalue())
        if re.fullmatch(r"(?:100|[1-9]?\d)%",value.strip()):
            return True
    estimate=text((533,center-8,688,center+43))
    return "分钟" in estimate or "minutes" in estimate.lower()


def observe():
    clicked=json.loads(receipt.with_name("clicked.json").read_text())
    require(clicked["job"]==task["job"], "Submission receipt mismatch")
    right,top=result_layout()
    ids=[]
    pending=False
    center=top+round(256*zoom()/100)
    for i in range(count):
        if count>1:
            choose(i,right,top)
        if can_download(top):
            ids.append(saved_id()+":"+str(i+1))
        elif "生成失败" not in text((576,center-25,647,center+1)):
            require(time.time()-clicked["time"]/1000 < 7200, "Platform has not confirmed this result after two hours")
            pending=True
    if pending:
        return {"pending":True}
    return {"ids":ids} if ids else {"failed":True}


def save(identifier):
    index=next((i for i in range(count) if identifier==saved_id()+":"+str(i+1)),None)
    require(index is not None, "Unknown result")
    right,top=result_layout()
    if count>1:
        choose(index,right,top)
    require(can_download(top),"Result not downloadable")
    mouse(763,top-42)
    time.sleep(.8)
    require("下载" in text((748,top-91,780,top-67)), "Download control mismatch")
    target=Path(os.environ["TK_DESKTOP_TRANSFER_DIR"])/("symphony-"+task["job"]+"-"+str(index+1)+".mp4")
    require(not target.exists(),"Export already exists")
    click(763,top-42)
    wait(lambda:x("getactivewindow","getwindowname") in ("Save File","Save As","保存文件"), "Save dialog missing",15)
    x("key","ctrl+a")
    paste(str(target))
    x("key","Return")
    wait(lambda:target.is_file() and target.stat().st_size>1024 and not Path(str(target)+".crdownload").exists(),
         "Incomplete export",90)


def submit_once():
    protocol=receipt.with_name("submit-protocol.json")
    marker=receipt.with_name("platform-click.json")
    if protocol.exists():
        require(json.loads(protocol.read_text())=={"job":task["job"],"project":saved_id()}, "Draft identity mismatch")
        require(json.loads(receipt.with_name("clicked.json").read_text())["job"]==task["job"], "Submission grant mismatch")
        if marker.exists():
            return
    align(445)
    preflight()
    require(project_id(address())==saved_id(), "Active project changed")
    if protocol.exists():
        with marker.open("x") as stream:
            json.dump({"job":task["job"],"time":time.time()},stream)
            stream.flush()
            os.fsync(stream.fileno())
    click(898,610)


def run():
    if action=="prepare":
        prepare()
        return
    select_project()
    if action=="submit":
        submit_once()
    elif action=="receipt":
        if receipt.with_name("submit-protocol.json").exists() and not receipt.with_name("platform-click.json").exists():
            submit_once()
            time.sleep(3.5)
        right,top=result_layout()
        if count>1:
            open_panel(right,top)
        else:
            center=top+round(256*zoom()/100)
            wait(lambda:can_download(top) or progress_visible(center) or "%" in read((584,center-33,637,center+3),"eng") or
                 "minutes" in read((537,center-10,685,center+46)).lower(), "Submission unconfirmed",20)
        print(saved_id())
    elif action=="observe":
        print(json.dumps(observe()))
    elif action=="save":
        save(sys.argv[3])
    elif action=="close":
        x("key","ctrl+w")
    else:
        raise ValueError("Unknown canvas action")


if __name__=="__main__":
    action,config=sys.argv[1:3]
    task=json.loads(Path(config).read_text())
    receipt=Path(config).with_name("canvas-project.url")
    model=task["model"]
    pro=model=="Video 1.5 Pro"
    count,duration=(task["preferences"][k] for k in ("count","duration"))
    require(model in MODELS and 1<=count<=3 and (duration==5 if pro else 4<=duration<=15)
            and len(task["files"])==1 and task["prompt"].strip(), "Unsupported canvas preferences")
    run()

