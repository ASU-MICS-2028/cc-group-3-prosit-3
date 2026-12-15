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

BOX = "rounded=1;arcSize=8;whiteSpace=wrap;html=1;align=left;verticalAlign=top;spacing=8;fillColor=#FFFFFF;" + FONT
EXT = "rounded=1;arcSize=10;whiteSpace=wrap;html=1;align=center;verticalAlign=middle;fillColor=#F7F8F8;strokeColor=#879196;" + FONT
EC2GRP = group("group_ec2_instance_contents", "#D86613", "#D86613")
CONTAINER = BOX + "strokeColor=#D86613;fontSize=11;"
MID = TEXT.replace("verticalAlign=top", "verticalAlign=middle")

# =====================================================================
# Page 1: AWS architecture as deployed
# =====================================================================
p = Page("aws", "SmartCity AWS", 2760, 2080)
p.v(b("SmartCity Accra: AWS architecture") + "<br><span style='font-size:13px;font-weight:normal'>dev environment, af-south-1 (Cape Town) · "
    "Terraform in infra/aws/ · containers as running on 15 Dec 2026 · every port, protocol and MQTT topic as built</span>",
    "text;html=1;align=left;verticalAlign=top;fontSize=22;fontColor=#232F3E;fontFamily=Helvetica;", 20, 14, 1600, 60)

# ---- groups (drawn first, so they sit underneath) ----
p.v("AWS Cloud · account 315224414532", group("group_aws_cloud_alt", "#232F3E", "#232F3E"), 360, 200, 2380, 1660)
p.v("Region af-south-1", group("group_region", "#00A4A6", "#147EBA", dashed=1), 660, 235, 2060, 1600)
p.v("VPC 10.40.0.0/16", group("group_vpc2", "#8C4FFF", "#8C4FFF"), 940, 560, 1320, 1220)
p.v("Availability Zone af-south-1a", AZ, 960, 600, 630, 1160)
p.v("Availability Zone af-south-1b", AZ, 1610, 600, 630, 1160)
p.v("Public subnet 10.40.1.0/24", subnet(True), 975, 640, 600, 160)
p.v("Public subnet 10.40.2.0/24", subnet(True), 1625, 640, 600, 160)
BOTTOM = "verticalAlign=bottom;spacingBottom=6;"
p.v("Private app subnet 10.40.11.0/24", subnet(False) + BOTTOM, 975, 830, 600, 590)
p.v("Private app subnet 10.40.12.0/24", subnet(False), 1625, 830, 600, 590)
p.v("Data subnet 10.40.21.0/24 · no route to the internet", subnet(False) + BOTTOM, 975, 1450, 600, 295)
p.v("Data subnet 10.40.22.0/24", subnet(False) + BOTTOM, 1625, 1450, 600, 295)
bridge_srv = p.v("Bridge server · t4g.micro · four containers from the one ECR image", EC2GRP, 990, 990, 570, 300)
asg = p.v("Auto Scaling group · 1–4 × t4g.small across both zones · scales on requests per target", ASG, 1300, 1325, 925, 90)

# ---- people and outside services (left column) ----
meteo = p.v(b("Open-Meteo", "weather"), EXT, 30, 120, 135, 50)
tiles = p.v(b("OpenFreeMap, CARTO", "map tiles"), EXT, 180, 120, 135, 50)
official = p.v(b("AMA official", "dashboard in the browser"), shp("users", "#232F3D"), 118, 262, 64, 64)
resident = p.v(b("Resident", "citizen app on a phone (PWA)"), shp("mobile_client", "#232F3D"), 131, 420, 38, 60)
public = p.v(b("Public, researchers", "open-data page, CSV / JSON", "CC BY 4.0"), shp("users", "#232F3D"), 118, 800, 64, 64)
openaq = p.v(b("OpenAQ archive", "public S3, no API key", "station 3025587, Madina"), shp("internet_alt2", "#232F3D"), 126, 1076, 48, 48)
dns = p.v(b("Hostinger DNS", "agroconnect.space CNAMEs:", "dashboard-sc, app-sc → CloudFront", "api-sc → ALB"),
          shp("internet_alt2", "#232F3D"), 126, 1290, 48, 48)

# ---- global edge (inside the cloud, outside the region) ----
cf_dash = p.v(b("CloudFront · dashboard-sc", "HTTPS only, TLS 1.2+"), res("cloudfront", "#8C4FFF"), 486, 270, 48, 48)
cf_app = p.v(b("CloudFront · app-sc", "HTTPS only, TLS 1.2+"), res("cloudfront", "#8C4FFF"), 486, 426, 48, 48)
p.v(b("ACM (us-east-1)", "certificates for", "both CloudFront names"), res("certificate_manager", "#DD344C"), 486, 900, 48, 48)
p.v(b("IAM", "one role per server,", "least privilege"), res("identity_and_access_management", "#DD344C"), 486, 1280, 48, 48)
p.v(b("AWS Budgets", "$75 warning, $140 limit"), res("budgets", "#7AA116"), 486, 1450, 48, 48)

s3_web = p.v(b("S3: dashboard build (web/)", "private, read only via OAC"), res("s3", "#7AA116"), 760, 270, 48, 48)
s3_app = p.v(b("S3: citizen app build (mobile/)", "private, read only via OAC"), res("s3", "#7AA116"), 760, 426, 48, 48)

# ---- VPC: public row ----
igw = p.v(b("Internet", "gateway"), shp("internet_gateway", "#8C4FFF").replace(
    "verticalLabelPosition=bottom;verticalAlign=top;", "verticalLabelPosition=top;verticalAlign=bottom;"), 908, 668, 64, 64)
nat = p.v(b("NAT instance (fck-nat) · t4g.nano", "outbound only: OpenAQ, ECR, Secrets Manager"),
          shp("instance2", "#ED7100", "right"), 1000, 724, 48, 48)
alb = p.v(b("Application Load Balancer", "HTTPS :443 api-sc (ACM cert, TLS 1.2+)", "/mqtt → broker :9001 · rest → API :8000",
            "health check GET /alerts · :80 → :443"), shp("application_load_balancer", "#8C4FFF", "right"), 1890, 676, 48, 48)

# ---- VPC: app row, zone a ----
broker = p.v(b("Mosquitto broker · t4g.micro", "eclipse-mosquitto 2.0.20 in Docker", ":1883 MQTT inside the VPC · :8883 MQTT + TLS",
               ":9001 MQTT over WebSockets, ALB only", "one password per device + topic ACL", "queue up to 100,000 messages per client"),
             shp("instance2", "#ED7100", "left"), 1480, 870, 48, 48)
sim = p.v(b("simulator", "11 devices, one MQTT login each", "every 60 s; drains every 10 s when rising"), CONTAINER, 1010, 1030, 240, 70)
feeder = p.v(b("OpenAQ feeder", "real PM2.5 as aq-madina-001", "14-day backfill, then every hour"), CONTAINER, 1290, 1030, 240, 70)
bridge = p.v(b("bridge", "checks each reading against the contract", "and its topic, spools, batch INSERT"), CONTAINER, 1010, 1150, 240, 70)
checker = p.v(b("alert checker", "every 30 s: drain ≥ 60 cm, or", "rising ≥ 15 cm in 15 min"), CONTAINER, 1290, 1150, 240, 70)
spool = p.v(b("EBS spool /data"), res("elastic_block_store", "#7AA116").replace(
    "verticalLabelPosition=bottom;verticalAlign=top;align=center;", "labelPosition=right;verticalLabelPosition=middle;align=left;verticalAlign=middle;spacingLeft=4;"),
    1026, 1238, 40, 40)

# ---- app row: API servers ----
api_a = p.v(b("API server"), shp("instance2", "#ED7100", "left"), 1420, 1335, 48, 48)
api_b = p.v(b("API server", "Docker :8000", "PM2.5 model inside"), shp("instance2", "#ED7100", "left"), 1904, 1335, 48, 48)

# ---- data row ----
db = p.v(b("TimescaleDB server · t4g.medium · PostgreSQL 16 + TimescaleDB :5432",
           "hypertables air_quality, waste, flood (raw kept 90 days) + hourly rollups",
           "alerts · alert_flags · citizen_reports · predictions · settings · drift views",
           "encrypted EBS data volume · daily snapshots (DLM, 7 kept)"),
         shp("instance2", "#ED7100"), 1246, 1520, 48, 48)

# ---- regional services, right of the VPC ----
p.v(b("Amazon ECR", "smartcity-dev-app image", "(API, bridge, alerts, simulator,", "feeder) · linux/arm64"), res("ecr", "#ED7100"), 2380, 640, 48, 48)
p.v(b("Systems Manager", "Session Manager, no SSH"), res("systems_manager", "#E7157B"), 2560, 640, 48, 48)
p.v(b("ACM (af-south-1)", "api-sc certificate", "for the ALB"), res("certificate_manager", "#DD344C"), 2380, 900, 48, 48)
p.v(b("CloudWatch dashboard", "golden signals: latency,", "traffic, errors, saturation"), res("cloudwatch_2", "#E7157B"), 2560, 900, 48, 48)
secrets = p.v(b("Secrets Manager", "DB, MQTT bridge + dashboard", "passwords, TLS cert, admin token"), res("secrets_manager", "#DD344C"), 2380, 1323, 48, 48)
cw = p.v(b("CloudWatch Logs + alarms", "4 alarms: 5xx > 5%, p95 latency,", "unhealthy hosts, NAT status"), res("cloudwatch_2", "#E7157B"), 2380, 1476, 48, 48)
sns = p.v(b("SNS: alarms"), res("sns", "#E7157B"), 2530, 1476, 48, 48)
email = p.v(b("Email to the team"), "rounded=1;whiteSpace=wrap;html=1;fillColor=#FFFFFF;strokeColor=#E7157B;" + FONT, 2615, 1483, 95, 34)

# ---- requests from people ----
p.e(official, meteo, "", exit=(0.25, 0), entry=(0.5, 1), pts=[(134, 200), (97, 200)])
p.e(official, tiles, "", exit=(0.75, 0), entry=(0.5, 1), pts=[(166, 200), (247, 200)])
p.e(official, cf_dash, "HTTPS dashboard-sc", exit=(1, 0.5), entry=(0, 0.5))
p.e(resident, cf_app, "HTTPS app-sc", exit=(1, 0.5), entry=(0, 0.5))
p.e(cf_dash, s3_web, "OAC", exit=(1, 0.5), entry=(0, 0.5))
p.e(cf_app, s3_app, "OAC", exit=(1, 0.5), entry=(0, 0.5))
p.e(official, igw, "", exit=(0, 0.85), entry=(0, 0.35), pts=[(40, 316), (40, 690)])
p.e(resident, igw, "HTTPS api-sc (REST) · wss api-sc/mqtt (dashboard)", exit=(0, 0.5), entry=(0, 0.35), pts=[(40, 450), (40, 690)], lx=0.3)
p.e(public, igw, "HTTPS api-sc/open-data", exit=(1, 0.5), entry=(0, 0.75), pts=[(870, 832), (870, 716)])
p.e(igw, alb, "HTTPS :443", exit=(1, 0.5), entry=(0, 0.5))

# ---- inside the VPC ----
p.e(alb, broker, "wss /mqtt → :9001 · read-only 'dashboard' login", exit=(0.2, 1), entry=(0.5, 0), pts=[(1900, 815), (1504, 815)])
p.e(alb, api_b, ":8000", exit=(0.8, 1), entry=(0.5, 0), pts=[(1928, 1335)])
p.e(alb, api_a, "", exit=(0.8, 1), entry=(0.5, 0), pts=[(1928, 1308), (1444, 1308)])
p.e(sim, broker, "MQTT :1883 · publish accra/‹area›/‹domain›/‹device› · QoS 1", exit=(0.5, 0), entry=(0.5, 1), pts=[(1130, 975), (1504, 975)], lx=-0.2)
p.e(feeder, broker, "", exit=(0.5, 0), entry=(0.5, 1), pts=[(1410, 975), (1504, 975)])
p.e(broker, bridge, "subscribe accra/+/+/+ · QoS 1, persistent session", exit=(1, 0.5), entry=(0.5, 0),
    pts=[(1550, 894), (1550, 1125), (1130, 1125)], lx=0.55)
p.e(bridge, spool, "", exit=(0.15, 1), entry=(0.5, 0))
p.e(bridge, db, "INSERT :5432", exit=(0, 0.5), entry=(0, 0.5), pts=[(1000, 1185), (1000, 1544)])
p.e(checker, db, "read flood · write alerts", style="startArrow=block;startFill=1;", exit=(0, 0.5), entry=(0.5, 0),
    pts=[(1270, 1185)], lx=0.3)
p.e(api_a, db, "SQL :5432", exit=(0.5, 1), entry=(1, 0.5), pts=[(1444, 1544)])

# ---- outbound and managed services ----
p.e(bridge_srv, nat, "outbound", style=OUTBOUND, exit=(0.0596, 0), entry=(0.5, 1))
p.e(nat, igw, "", style=OUTBOUND, exit=(0, 0.5), entry=(1, 0.8), pts=[(986, 748), (986, 719)])
p.e(igw, openaq, "OpenAQ archive, hourly (via NAT)", style=OUTBOUND, exit=(0.5, 1), entry=(1, 0.5),
    pts=[(940, 760), (905, 760), (905, 1100)])
p.e(api_b, secrets, "read secrets at boot", exit=(1, 0.25), entry=(0, 0.5))
p.e(api_b, cw, "logs + metrics", exit=(1, 0.75), entry=(0, 0.5), pts=[(2290, 1371), (2290, 1500)])
p.e(cw, sns, "alarm", style=ASYNC, exit=(1, 0.5), entry=(0, 0.5))
p.e(sns, email, "", style=ASYNC, exit=(1, 0.5), entry=(0, 0.5))

p.v("<b>Security controls</b>"
    "<br>• Only the ALB and the two CloudFront names face the internet. Every server is in a private subnet; the data subnets have no route out "
    "and a NACL that lets in only 5432 from the app subnets."
    "<br>• Security groups: API :8000 and broker :9001 only from the ALB; broker :1883 only from inside the VPC; TimescaleDB :5432 only from the app servers."
    "<br>• TLS on every public endpoint; EBS volumes and S3 encrypted; both buckets block all public access."
    "<br>• MQTT: no anonymous clients; a device may write only its own topic and read nothing; the bridge and the dashboard may only read accra/#."
    "<br>• No keys in code or images: every server reads Secrets Manager at boot through its IAM role. Admin endpoints need a bearer token.",
    "rounded=1;arcSize=3;whiteSpace=wrap;html=1;align=left;verticalAlign=top;spacing=12;fillColor=#FFFFFF;strokeColor=#DD344C;" + FONT,
    2290, 1600, 420, 225)

# ---- how code and the model reach AWS (outside the cloud) ----
p.v("<b>How code and the model reach AWS</b> (by hand from a laptop; CI checks but doesn't deploy)",
    TEXT.replace("fontColor=#232F3E", "fontColor=#232F3E;fontSize=13"), 360, 1885, 1200, 24)
STEP = BOX + "strokeColor=#5A6C86;"
s1 = p.v(b("1 · Pull request on GitHub", "checks.yml: contract, sensor, ingest and API", "tests; web tests + build; change-file check"), STEP, 360, 1915, 330, 72)
s2 = p.v(b("2 · Build the image", "docker buildx, linux/arm64,", "tagged with the commit → push to ECR"), STEP, 740, 1915, 300, 72)
s3 = p.v(b("3 · terraform apply (state in S3)", "new image_tag → launch template →", "ASG instance refresh, one server at a time"), STEP, 1090, 1915, 330, 72)
s4 = p.v(b("Dashboard and citizen app", "npm test + build → aws s3 sync →", "CloudFront invalidation"), STEP, 1520, 1915, 300, 72)
s5 = p.v(b("PM2.5 model", "train.py on 13 months of real hourly rollups → MLflow (local)", "→ pm25-forecast.joblib committed → copied into the image"), STEP, 1870, 1915, 420, 72)
p.e(s1, s2, "merge", exit=(1, 0.5), entry=(0, 0.5))
p.e(s2, s3, "", exit=(1, 0.5), entry=(0, 0.5))

# ---- legend ----
p.v("", "rounded=0;whiteSpace=wrap;html=1;fillColor=none;strokeColor=#AAB7B8;", 360, 2015, 2380, 46)
p.v("<b>Legend</b>", MID, 376, 2023, 70, 30)
for i, (style, words) in enumerate([("", "request or data (HTTPS / MQTT / SQL)"), (ASYNC, "asynchronous alarm"), (OUTBOUND, "outbound internet (via NAT)")]):
    x = 470 + i * 360
    a = p.v("", "text;", x, 2038, 1, 1)
    z = p.v("", "text;", x + 80, 2038, 1, 1)
    p.e(a, z, "", style=style)
    p.v(words, MID, x + 92, 2023, 250, 30)
p.v("Orange boxes inside the bridge server are Docker containers. Everything runs in af-south-1 except CloudFront, IAM, Budgets and the "
    "CloudFront certificates (us-east-1).", MID.replace("fontColor=#232F3E", "fontColor=#5A6C86"), 1560, 2017, 1170, 42)

# =====================================================================
# Page 2: data flow, left to right
# =====================================================================
d = Page("flow", "SmartCity data flow", 1920, 890)
d.v(b("SmartCity Accra: how a reading becomes an alert, a forecast and open data") +
    "<br><span style='font-size:13px;font-weight:normal'>Every box runs on AWS today, except the dashed one, which runs on a laptop.</span>",
    "text;html=1;align=left;verticalAlign=top;fontSize=20;fontColor=#232F3E;fontFamily=Helvetica;", 20, 14, 1400, 56)

LANES = [("1 · Collect", 30, "#7AA116", "#F2F6E8"), ("2 · Move", 400, "#8C4FFF", "#F4EFFF"),
         ("3 · Store and check", 770, "#C925D1", "#FBEFFC"), ("4 · Serve", 1140, "#ED7100", "#FDF3EA"),
         ("5 · Use", 1510, "#147EBA", "#EAF4FA")]
LW, LY, LH = 350, 90, 760
for name, x, stroke, fill in LANES:
    d.v(name, f"rounded=0;whiteSpace=wrap;html=1;verticalAlign=top;fontStyle=1;fontSize=14;spacingTop=8;"
              f"fillColor={fill};strokeColor={stroke};fontColor={stroke};fontFamily=Helvetica;", x, LY, LW, LH)

def node(lane, y, h, html, dashed=False, x=None, w=None):
    _, lx, stroke, _ = LANES[lane]
    st = (f"rounded=1;arcSize=6;whiteSpace=wrap;html=1;align=left;verticalAlign=top;spacing=10;fillColor=#FFFFFF;"
          f"strokeColor={stroke};strokeWidth=1.5;" + FONT + ("dashed=1;" if dashed else ""))
    return d.v(html, st, x if x is not None else lx + 25, y, w or LW - 50, h)

sensors = node(0, 150, 150, b("Simulated sensors", "11 devices in 5 neighbourhoods:", "5 PM2.5, 4 bin fill, 2 drain level",
                               "JSON reading (contracts/sensor-reading)", "every 60 s; drains every 10 s when rising"))
feeder = node(0, 380, 120, b("OpenAQ feeder", "real PM2.5, Madina (station 3025587)", "reads the public S3 archive hourly,",
                             "publishes as device aq-madina-001"))
archive = node(0, 600, 80, b("OpenAQ archive", "public, no API key, a few days behind"))
mq = node(1, 230, 160, b("Mosquitto broker", "topic accra/‹area›/‹domain›/‹device›", "QoS 1 (at least once)",
                         "a device may write only its own topic", "bridge + dashboard may only read accra/#", ":1883 · :8883 TLS · :9001 wss"))
br = node(1, 470, 150, b("Bridge", "subscribes accra/+/+/+ (persistent session)", "rejects readings that break the contract",
                         "or claim another device's topic", "appends to the spool on disk, then", "batch INSERT; replays after a DB outage"))
tsdb = node(2, 230, 190, b("TimescaleDB", "air_quality · waste · flood", "&nbsp;&nbsp;raw readings, kept 90 days", "&nbsp;&nbsp;hourly rollups, kept",
                           "alerts · alert_flags · citizen_reports", "predictions · settings (season)", "drift views: forecast vs measured"))
checker = node(2, 500, 120, b("Alert checker (every 30 s)", "flood warning: drain ≥ 60 cm, clears < 50", "anomaly: rose ≥ 15 cm in 15 min,",
                              "clears < 5 · writes alerts"), x=830, w=265)
learn = node(2, 720, 95, b("Forecast model (offline, on a laptop)", "train.py on 13 months of real Madina hourly rollups → MLflow registry → pm25-forecast.joblib, committed and copied into the API image.",
                            "ml/drift.py scores served forecasts against what was measured."), dashed=True, x=795, w=670)
wss = node(3, 130, 80, b("ALB /mqtt (wss)", "→ broker :9001, read-only login"))
api = node(3, 260, 360, b("API (api-sc)", "GET /readings, /readings/latest", "GET /alerts", "GET /predictions/pm25",
                          "&nbsp;&nbsp;1–48 h, pm25-hgb-v2; naive forecast", "&nbsp;&nbsp;as fallback; every forecast logged",
                          "GET /open-data/{domain}", "&nbsp;&nbsp;completed hours, thin hours hidden",
                          "POST /reports, /alerts/{id}/flags", "GET /alert-flags, PUT /settings/season", "&nbsp;&nbsp;(admin token)",
                          "GET /reports (admin; on main, not yet", "&nbsp;&nbsp;deployed)"))
dash = node(4, 130, 130, b("AMA dashboard", "live readings over wss; polls the API", "if the socket drops · alerts, flags,",
                           "season, SDG 11 · weather from", "Open-Meteo, map tiles"))
citizen = node(4, 330, 120, b("Citizen app (PWA)", "readings per neighbourhood, alerts", "and why they fired · reports and flags",
                              "wait offline (service worker)"))
opendata = node(4, 520, 100, b("Open data users", "CSV / JSON per domain, CC BY 4.0"))

d.e(sensors, mq, "MQTT publish", exit=(1, 0.5), entry=(0, 0.3), pts=[(390, 225), (390, 278)])
d.e(archive, feeder, "HTTPS, hourly", exit=(0.5, 0), entry=(0.5, 1))
d.e(feeder, mq, "MQTT publish", exit=(1, 0.5), entry=(0, 0.7), pts=[(390, 440), (390, 342)])
d.e(mq, br, "deliver, QoS 1", exit=(0.5, 1), entry=(0.5, 0))
d.e(br, tsdb, "INSERT", exit=(1, 0.5), entry=(0, 0.75), pts=[(760, 545), (760, 372)])
d.e(tsdb, checker, "flood readings", exit=(0.4, 1), entry=(0.3208, 0))
d.e(checker, tsdb, "alerts", exit=(0.9, 0), entry=(0.9117, 1))
d.e(tsdb, learn, "hourly rollups", style="dashed=1;", exit=(0.08, 1), entry=(0.036, 0), lx=0.75)
d.e(learn, api, "model file in the image", style="dashed=1;", exit=(0.776, 0), entry=(0.5, 1))
d.e(mq, wss, "live", exit=(0.5, 0), entry=(0, 0.5), pts=[(575, 170)])
d.e(tsdb, api, "SQL", style="startArrow=block;startFill=1;", exit=(1, 0.3), entry=(0, 0.075))
d.e(wss, dash, "wss", exit=(1, 0.5), entry=(0, 0.3077))
d.e(api, dash, "HTTPS", exit=(1, 0.12), entry=(0, 0.8), pts=[(1500, 303), (1500, 234)])
d.e(api, citizen, "HTTPS", exit=(1, 0.36), entry=(0, 0.5), pts=[(1500, 390)])
d.e(api, opendata, "HTTPS", exit=(1, 0.75), entry=(0, 0.5), pts=[(1500, 530), (1500, 570)])

out = sys.argv[1]
open(out, "w").write('<mxfile host="drawio">' + p.xml() + d.xml() + "</mxfile>")
print("wrote", out)
