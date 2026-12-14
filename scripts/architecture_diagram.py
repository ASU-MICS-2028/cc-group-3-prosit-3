"""Generate docs/architecture-smartcity.drawio (2 pages) in the HealthConnect AWS4 style.
Absolute coordinates, every cell parented to the page root, edges routed with explicit waypoints."""
import sys
from xml.sax.saxutils import escape

FONT = "fontFamily=Helvetica;fontSize=12;fontColor=#232F3E;"
GRP = ("points=[[0,0],[1,1]];outlineConnect=0;gradientColor=none;html=1;whiteSpace=wrap;fontSize=12;fontStyle=1;"
       "container=0;pointerEvents=0;collapsible=0;recursiveResize=0;")


class Page:
    def __init__(self, pid, name, w, h):
        self.pid, self.name, self.w, self.h, self.cells, self.n = pid, name, w, h, [], 0

    def _id(self):
        self.n += 1
        return f"{self.pid}{self.n}"

    def v(self, value, style, x, y, w, h):
        i = self._id()
        self.cells.append(f'<mxCell id="{i}" value="{escape(value, {chr(34): "&quot;"})}" style="{style}" vertex="1" parent="1">'
                          f'<mxGeometry x="{x}" y="{y}" width="{w}" height="{h}" as="geometry"/></mxCell>')
        return i

    def e(self, src, dst, label="", style="", pts=(), exit=None, entry=None, lx=None):
        i = self._id()
        st = ("edgeStyle=orthogonalEdgeStyle;rounded=0;html=1;endArrow=block;endFill=1;endSize=6;strokeWidth=1.5;"
              "fontSize=11;fontColor=#232F3E;labelBackgroundColor=#FFFFFF;strokeColor=#232F3E;" + style)
        if exit: st += f"exitX={exit[0]};exitY={exit[1]};exitDx=0;exitDy=0;"
        if entry: st += f"entryX={entry[0]};entryY={entry[1]};entryDx=0;entryDy=0;"
        geo = '<mxGeometry relative="1" as="geometry">'
        if lx is not None: geo = f'<mxGeometry x="{lx}" relative="1" as="geometry">'
        if pts:
            geo += "<Array as=\"points\">" + "".join(f'<mxPoint x="{x}" y="{y}"/>' for x, y in pts) + "</Array>"
        geo += "</mxGeometry>"
        self.cells.append(f'<mxCell id="{i}" value="{escape(label)}" style="{st}" edge="1" parent="1" source="{src}" target="{dst}">{geo}</mxCell>')
        return i

    def xml(self):
        return (f'<diagram id="{self.pid}" name="{self.name}"><mxGraphModel dx="{self.w}" dy="{self.h}" grid="1" gridSize="10" guides="1" '
                f'tooltips="1" connect="1" arrows="1" fold="1" page="1" pageScale="1" pageWidth="{self.w}" pageHeight="{self.h}" '
                f'background="#FFFFFF" math="0" shadow="0"><root><mxCell id="0"/><mxCell id="1" parent="0"/>'
                + "".join(self.cells) + "</root></mxGraphModel></diagram>")


# ---------- style helpers ----------
def group(icon, stroke, font, dashed=0, fill="none", extra=""):
    return (GRP + f"shape=mxgraph.aws4.group;verticalAlign=top;align=left;spacingLeft=30;grIcon=mxgraph.aws4.{icon};"
            f"strokeColor={stroke};fillColor={fill};fontColor={font};dashed={dashed};" + extra)

def subnet(public):
    if public:
        return group("group_security_group", "#7AA116", "#248814", fill="#F2F6E8", extra="grStroke=0;")
    return group("group_security_group", "#00A4A6", "#147EBA", fill="#E6F6F7", extra="grStroke=0;")

AZ = "fillColor=none;strokeColor=#147EBA;dashed=1;verticalAlign=top;fontStyle=1;fontColor=#147EBA;whiteSpace=wrap;html=1;fontSize=12;"
ASG = (GRP + "shape=mxgraph.aws4.groupCenter;verticalAlign=bottom;align=center;spacingBottom=6;grIcon=mxgraph.aws4.group_auto_scaling_group;"
       "grStroke=1;strokeColor=#D86613;fillColor=none;fontColor=#D86613;dashed=1;")

def res(icon, color):  # square service icon, label underneath
    return (f"sketch=0;outlineConnect=0;strokeColor=#ffffff;dashed=0;html=1;aspect=fixed;shape=mxgraph.aws4.resourceIcon;"
            f"resIcon=mxgraph.aws4.{icon};fillColor={color};verticalLabelPosition=bottom;verticalAlign=top;align=center;" + FONT)

def shp(shape, color, side="bottom"):  # outline resource shape; label below / right / left
    pos = {"bottom": "verticalLabelPosition=bottom;verticalAlign=top;align=center;",
           "right": "labelPosition=right;verticalLabelPosition=middle;align=left;verticalAlign=middle;spacingLeft=4;",
           "left": "labelPosition=left;verticalLabelPosition=middle;align=right;verticalAlign=middle;spacingRight=4;"}[side]
    return (f"sketch=0;outlineConnect=0;gradientColor=none;strokeColor=none;dashed=0;html=1;aspect=fixed;pointerEvents=1;"
            f"shape=mxgraph.aws4.{shape};fillColor={color};" + pos + FONT)

TEXT = "text;html=1;align=left;verticalAlign=top;whiteSpace=wrap;" + FONT
ASYNC = "dashed=1;strokeColor=#E7157B;fontColor=#E7157B;"
OUTBOUND = "dashed=1;strokeColor=#879196;strokeWidth=1.2;fontColor=#5A6C86;endArrow=block;"


def b(title, *lines):
    return f"<b>{title}</b>" + "".join(f"<br>{l}" for l in lines)


# =====================================================================
# Page 1: AWS architecture as deployed
# =====================================================================
p = Page("aws", "SmartCity AWS", 1920, 1390)
p.v(b("SmartCity Accra: AWS architecture") + "<br><span style='font-size:13px;font-weight:normal'>dev environment, af-south-1 (Cape Town) · "
    "Terraform in infra/aws/ · as deployed December 2026</span>",
    "text;html=1;align=left;verticalAlign=top;fontSize=20;fontColor=#232F3E;fontFamily=Helvetica;", 20, 14, 1000, 56)

p.v("AWS Cloud · account 315224414532", group("group_aws_cloud_alt", "#232F3E", "#232F3E"), 240, 80, 1660, 1210)
p.v("Region af-south-1", group("group_region", "#00A4A6", "#147EBA", dashed=1), 470, 112, 1410, 1158)
p.v("VPC 10.40.0.0/16", group("group_vpc2", "#8C4FFF", "#8C4FFF"), 560, 250, 900, 880)
p.v("Availability Zone af-south-1a", AZ, 580, 280, 420, 835)
p.v("Availability Zone af-south-1b", AZ, 1020, 280, 420, 835)
p.v("Public subnet 10.40.1.0/24", subnet(True), 595, 315, 390, 185)
p.v("Public subnet 10.40.2.0/24", subnet(True), 1035, 315, 390, 185)
p.v("Private app subnet 10.40.11.0/24", subnet(False), 595, 515, 390, 415)
p.v("Private app subnet 10.40.12.0/24", subnet(False), 1035, 515, 390, 415)
p.v("Data subnet 10.40.21.0/24", subnet(False) + "verticalAlign=bottom;spacingBottom=6;", 595, 945, 390, 155)
p.v("Data subnet 10.40.22.0/24", subnet(False) + "verticalAlign=bottom;spacingBottom=6;", 1035, 945, 390, 155)
p.v("Auto Scaling group · 1–4 × t4g.small<br><span style='font-weight:normal'>scales on requests per target</span>",
    ASG, 800, 760, 625, 155)

# clients and outside services (left column)
official = p.v(b("AMA official", "dashboard in the browser"), shp("users", "#232F3D"), 88, 118, 64, 64)
resident = p.v(b("Resident / public", "citizen app PWA (app-sc)", "open-data page, CC BY 4.0"),
               shp("mobile_client", "#232F3D"), 101, 335, 38, 60)
dns = p.v(b("Hostinger DNS", "agroconnect.space CNAMEs:", "dashboard-sc, app-sc → CloudFront", "api-sc → ALB"),
          shp("internet_alt2", "#232F3D"), 96, 560, 48, 48)
openaq = p.v(b("OpenAQ API", "real PM2.5 readings,", "Madina station"), shp("internet_alt2", "#232F3D"), 96, 800, 48, 48)

# edge-of-AWS services
cf = p.v(b("Amazon CloudFront", "dashboard-sc, app-sc · HTTPS only", "certs from ACM (us-east-1)"), res("cloudfront", "#8C4FFF"), 300, 126, 48, 48)
s3 = p.v(b("S3: dashboard + app files", "two private buckets, read via OAC"), res("s3", "#7AA116"), 640, 126, 48, 48)
budgets = p.v(b("AWS Budgets", "$75 warning, $140 limit"), res("budgets", "#7AA116"), 300, 1060, 48, 48)
iam = p.v(b("IAM", "one role per server,", "least privilege"), res("identity_and_access_management", "#DD344C"), 300, 900, 48, 48)

# VPC contents
igw = p.v(b("Internet", "gateway"), shp("internet_gateway", "#8C4FFF"), 536, 341, 48, 48)
nat = p.v(b("NAT instance (fck-nat)", "t4g.nano · outbound only"), shp("instance2", "#ED7100", "right"), 620, 400, 48, 48)
alb = p.v(b("Application Load Balancer", "HTTPS :443 · ACM, TLS 1.2+", "/mqtt → broker :9001", ":80 redirects to :443"),
          shp("application_load_balancer", "#8C4FFF"), 1280, 341, 48, 48)
broker = p.v(b("Mosquitto broker · t4g.micro", ":1883 inside the VPC · :8883 TLS", ":9001 WebSockets, from the ALB only",
               "one login per device + topic ACL"), shp("instance2", "#ED7100", "right"), 700, 575, 48, 48)
bridge = p.v(b("Bridge server · t4g.micro", "bridge (spools to disk if the DB is down)", "alert checker",
               "simulator + OpenAQ feeder (pilot)"), shp("instance2", "#ED7100", "right"), 700, 665, 48, 48)
api_a = p.v(b("API server", "Docker :8000", "forecast model"), shp("instance2", "#ED7100", "right"), 830, 790, 48, 48)
api_b = p.v(b("API server", "same image"), shp("instance2", "#ED7100", "left"), 1150, 790, 48, 48)
db = p.v(b("TimescaleDB server · t4g.medium", "PostgreSQL 16 + TimescaleDB :5432", "EBS data volume, daily snapshots"),
         shp("instance2", "#ED7100"), 700, 965, 48, 48)

# regional services (right of the VPC)
ecr = p.v(b("Amazon ECR", "API + ingest image"), res("ecr", "#ED7100"), 1520, 560, 48, 48)
ssm = p.v(b("Systems Manager", "Session Manager (no SSH)"), res("systems_manager", "#E7157B"), 1720, 560, 48, 48)
secrets = p.v(b("Secrets Manager", "DB + MQTT passwords,", "TLS cert, admin token"), res("secrets_manager", "#DD344C"), 1560, 778, 48, 48)
cw = p.v(b("CloudWatch", "logs, golden", "signals, 4 alarms"), res("cloudwatch_2", "#E7157B"), 1560, 910, 48, 48)
sns = p.v(b("SNS: alarms", "email if 5xx > 5%"), res("sns", "#E7157B"), 1690, 910, 48, 48)
email = p.v(b("Email to the team"), "rounded=1;whiteSpace=wrap;html=1;fillColor=#FFFFFF;strokeColor=#E7157B;" + FONT, 1775, 917, 100, 34)

# ---- edges (requests) ----
p.e(official, cf, "HTTPS dashboard-sc", exit=(1, 0.5), entry=(0, 0.5))
p.e(cf, s3, "OAC", exit=(1, 0.5), entry=(0, 0.5))
p.e(resident, cf, "HTTPS app-sc", exit=(0, 0.5), entry=(0.5, 0), pts=[(40, 365), (40, 74), (324, 74)], lx=0.55)
p.e(official, igw, "HTTPS + wss api-sc", exit=(1, 0.8), entry=(0.5, 0), pts=[(200, 169), (200, 290), (560, 290)])
p.e(resident, igw, "HTTPS api-sc", exit=(1, 0.5), entry=(0, 0.5))
p.e(igw, alb, "HTTPS :443", exit=(1, 0.5), entry=(0, 0.5))
p.e(alb, broker, "wss /mqtt → :9001", exit=(1, 0.7), entry=(0.5, 0), pts=[(1395, 375), (1395, 552), (724, 552)])
p.e(alb, api_b, ":8000", exit=(1, 0.3), entry=(0.5, 0), pts=[(1410, 355), (1410, 750), (1174, 750)])
p.e(alb, api_a, "", exit=(1, 0.3), entry=(0.5, 0), pts=[(1410, 355), (1410, 750), (854, 750)])
p.e(bridge, broker, "MQTT :1883", exit=(0.5, 0), entry=(0.5, 1), style="startArrow=block;startFill=1;")
p.e(bridge, db, "SQL :5432 · readings, alerts", exit=(0.5, 1), entry=(0.5, 0))
p.e(api_a, db, "SQL :5432", exit=(0.5, 1), entry=(1, 0.5), pts=[(854, 989)])
p.e(api_b, secrets, "read secrets at start-up", exit=(1, 0.25), entry=(0, 0.5))
p.e(api_b, cw, "logs + metrics", exit=(1, 0.75), entry=(0, 0.5), pts=[(1480, 826), (1480, 934)])

# ---- outbound via NAT, and async alarm path ----
p.e(bridge, nat, "", style=OUTBOUND, exit=(0, 0.5), entry=(0.5, 1), pts=[(610, 689), (610, 475), (644, 475)])
p.e(nat, igw, "", style=OUTBOUND, exit=(0, 0.5), entry=(1, 0.85), pts=[(600, 424), (600, 382)])
p.e(igw, openaq, "OpenAQ API (outbound)", style=OUTBOUND, exit=(0.5, 1), entry=(1, 0.5), pts=[(560, 824)])
p.e(cw, sns, "alarm", style=ASYNC, exit=(1, 0.5), entry=(0, 0.5))
p.e(sns, email, "", style=ASYNC, exit=(1, 0.5), entry=(0, 0.5))

p.v("<b>Security controls</b>"
    "<br>• Security groups: the ALB accepts 80/443 from the internet; API servers accept :8000 and the broker :9001 only from the ALB; TimescaleDB accepts 5432 only from the app servers."
    "<br>• Data subnets have no route to the internet and a NACL that allows 5432 from the app subnets only; app subnets reach out only through the NAT instance."
    "<br>• Encrypted in transit (TLS on every public endpoint, MQTT TLS on 8883) and at rest (EBS volumes, S3). Both buckets block all public access."
    "<br>• No keys in code: servers read Secrets Manager at start-up through their IAM role. Admin endpoints need a bearer token; the dashboard's MQTT login is read-only.",
    "rounded=1;arcSize=4;whiteSpace=wrap;html=1;align=left;verticalAlign=top;spacing=12;fillColor=#FFFFFF;strokeColor=#DD344C;" + FONT,
    560, 1145, 1300, 112)

# legend
p.v("", "rounded=0;whiteSpace=wrap;html=1;fillColor=none;strokeColor=#AAB7B8;", 240, 1306, 1660, 46)
p.v("<b>Legend</b>", TEXT.replace("verticalAlign=top", "verticalAlign=middle"), 256, 1314, 70, 30)
for i, (style, words) in enumerate([("", "request (HTTPS / MQTT / SQL)"), (ASYNC, "asynchronous alarm"), (OUTBOUND, "outbound internet (via NAT)")]):
    x = 360 + i * 330
    a = p.v("", "text;", x, 1329, 1, 1)
    z = p.v("", "text;", x + 80, 1329, 1, 1)
    p.e(a, z, "", style=style)
    p.v(words, TEXT.replace("verticalAlign=top", "verticalAlign=middle"), x + 92, 1314, 220, 30)
p.v("Everything runs in af-south-1 except CloudFront, IAM and Budgets (global) and the CloudFront certificate (us-east-1).",
    TEXT.replace("verticalAlign=top", "verticalAlign=middle").replace("fontColor=#232F3E", "fontColor=#5A6C86"), 1350, 1310, 540, 40)

# =====================================================================
# Page 2: data flow, left to right
# =====================================================================
d = Page("flow", "SmartCity data flow", 1920, 790)
d.v(b("SmartCity Accra: how a reading becomes an alert, a forecast and open data") +
    "<br><span style='font-size:13px;font-weight:normal'>Every box runs on AWS today.</span>",
    "text;html=1;align=left;verticalAlign=top;fontSize=20;fontColor=#232F3E;fontFamily=Helvetica;", 20, 14, 1200, 56)

LANES = [("1 · Collect", 30, "#7AA116", "#F2F6E8"), ("2 · Move", 400, "#8C4FFF", "#F4EFFF"),
         ("3 · Store and check", 770, "#C925D1", "#FBEFFC"), ("4 · Serve", 1140, "#ED7100", "#FDF3EA"),
         ("5 · Use", 1510, "#147EBA", "#EAF4FA")]
LW, LY, LH = 350, 90, 610
for name, x, stroke, fill in LANES:
    d.v(name, f"rounded=0;whiteSpace=wrap;html=1;verticalAlign=top;fontStyle=1;fontSize=14;spacingTop=8;"
              f"fillColor={fill};strokeColor={stroke};fontColor={stroke};fontFamily=Helvetica;", x, LY, LW, LH)

def node(lane, y, h, html, dashed=False):
    _, x, stroke, _ = LANES[lane]
    st = (f"rounded=1;arcSize=6;whiteSpace=wrap;html=1;align=left;verticalAlign=top;spacing=10;fillColor=#FFFFFF;"
          f"strokeColor={stroke};strokeWidth=1.5;" + FONT + ("dashed=1;" if dashed else ""))
    return d.v(html, st, x + 25, y, LW - 50, h)

sensors = node(0, 160, 120, b("Simulated sensors", "5 PM2.5 monitors, 4 bin-fill sensors,", "2 drain gauges in 5 neighbourhoods",
                               "one MQTT login each"))
feeder = node(0, 380, 100, b("OpenAQ feeder", "real PM2.5 from the Madina station,", "same topics as a sensor"))
openaq2 = node(0, 590, 80, b("OpenAQ API", "public air-quality archive"))
mq = node(1, 250, 120, b("Mosquitto broker", "MQTT, QoS 1 (at least once)", "per-device login + topic ACL", "TLS :8883 · wss :9001"))
br = node(1, 480, 110, b("Bridge", "checks each reading,", "spools to disk if the DB is down,", "inserts in batches"))
tsdb = node(2, 250, 160, b("TimescaleDB", "readings (raw kept 90 days)", "hourly rollups (kept)", "alerts · alert flags", "reports · season setting"))
checker = node(2, 520, 110, b("Alert checker", "compares new readings with", "each domain's levels for the season,", "writes alerts"))
wss = node(3, 130, 80, b("ALB /mqtt (wss)", "read-only live stream"))
api = node(3, 290, 250, b("API", "GET /readings, /readings/latest", "GET /alerts", "GET /predictions/pm25", "&nbsp;&nbsp;forecast 1–48 h (pm25-hgb-v2),",
                          "&nbsp;&nbsp;naive forecast as fallback", "GET /open-data (+ public page)", "POST /reports, /alerts/{id}/flags",
                          "GET /alert-flags, PUT /settings/season", "&nbsp;&nbsp;(admin token)"))
dash = node(4, 130, 120, b("AMA dashboard", "live readings, worst sensor first,", "polls the API if the socket drops,", "resident flags · SDG 11 · season"))
citizen = node(4, 330, 120, b("Citizen app (PWA)", "air, bins, drains per neighbourhood,", "reports and flags wait offline,", "\"why am I seeing this?\""))
opendata = node(4, 530, 100, b("Open data users", "completed hours only, thin hours", "hidden, CC BY 4.0"))

d.e(sensors, mq, "publish", exit=(1, 0.5), entry=(0, 0.25), pts=[(390, 220), (390, 280)])
d.e(openaq2, feeder, "poll", exit=(0.5, 0), entry=(0.5, 1))
d.e(feeder, mq, "publish", exit=(1, 0.5), entry=(0, 0.75), pts=[(390, 430), (390, 340)])
d.e(mq, br, "subscribe", exit=(0.5, 1), entry=(0.5, 0))
d.e(br, tsdb, "INSERT", exit=(1, 0.5), entry=(0, 0.75), pts=[(760, 535), (760, 370)])
d.e(tsdb, checker, "new readings", exit=(0.3, 1), entry=(0.3, 0))
d.e(checker, tsdb, "alerts", exit=(0.7, 0), entry=(0.7, 1))
d.e(mq, wss, "live", exit=(0.5, 0), entry=(0, 0.5), pts=[(575, 170)])
d.e(tsdb, api, "SQL", style="startArrow=block;startFill=1;", exit=(1, 0.5), entry=(0, 0.16))
d.e(wss, dash, "", exit=(1, 0.5), entry=(0, 0.333))
d.e(api, dash, "HTTPS", exit=(1, 0.15), entry=(0, 0.75), pts=[(1500, 327), (1500, 220)])
d.e(api, citizen, "HTTPS", exit=(1, 0.45), entry=(0, 0.5), pts=[(1500, 402), (1500, 390)])
d.e(api, opendata, "HTTPS", exit=(1, 0.85), entry=(0, 0.5), pts=[(1500, 502), (1500, 580)])

d.v("<b>Not shown:</b> CloudWatch watches every box (logs, golden signals, SNS email on errors). "
    "Bin pickup routes (#112) and the forecast drift log (#111) are merged but not drawn.",
    TEXT.replace("fontColor=#232F3E", "fontColor=#5A6C86"), 30, 715, 1830, 40)

out = sys.argv[1]
open(out, "w").write('<mxfile host="drawio">' + p.xml() + d.xml() + "</mxfile>")
print("wrote", out)
