/* A.P. Enterprises — Complete 260+ IP Camera, NVR & DVR Brand Database
 * Includes default RTSP paths, HTTP snapshot paths, SDK/ONVIF ports, & protocol hints
 */
const RAW_BRANDS = [
  // 0-9
  '2N', '360 Vision Technology', '3xLOGIC', '3S', '4K Security', '5ive',
  // A
  'ABUS', 'ACTi', 'ADT', 'A1Webcam', 'A4Tech', 'AirLive', 'Ajax', 'Akuvox', 'Alibi', 'ALDO',
  'ALLNET', 'Amcrest', 'Annke', 'Anlapus', 'Anran', 'Anpviz', 'Aoni', 'Aqara', 'Arecont Vision',
  'Arlo', 'ASECAM', 'AVE', 'AVTech', 'Avigilon', 'Avtron', 'AVYCON', 'Axis', 'AvertX',
  'Active Vision', 'Anviz', 'AlphaTech', 'Asoni', 'ARM Electronics',
  // B
  'Basler', 'BCS', 'BCS Line', 'BEWARD', 'BESDER', 'Blink', 'Blurams', 'Boavision', 'Bolide',
  'Bolin Technology', 'Bosch', 'Brickcom', 'Bullwark', 'Borsatec', 'Burg Wächter', 'BitronVideo',
  'Batko', 'Bunker Hill Security',
  // C
  'Canon', 'Camius', 'Campark', 'Cantonk', 'Cantek', 'Cisco Meraki', 'CNB', 'Cohu', 'Comelit',
  'Commax', 'Costar', 'Ctronics', 'Coolcam', 'Centrix', 'CCTV Star', 'COP USA', 'Corum CCTV',
  // D
  'Dahua', 'Dallmeier', 'D-Link', 'DITS Vision', 'Defender', 'Delta Dore', 'Digital Watchdog',
  'Digimerge', 'Dynacolor', 'Dedicated Micros', 'DRS Watchmaster', 'Dotworkz',
  // E
  'Eagle Eye Networks', 'Edimax', 'Eneo', 'ESCAM', 'ESPE', 'EZVIZ', 'Eufy', 'EverFocus',
  'Ernitec', 'Elbex', 'Elvox', 'EmpireTech', 'ecobee', 'Exacq', 'Etrovision',
  // F
  'Fanvil', 'Fermax', 'First Witness', 'FLIR', 'FlexWatch', 'Foscam', 'ForeNix', 'Fujinon', 'FINSE',
  // G
  'Galayou', 'Ganz', 'Geeni', 'GeoVision', 'Geutebrück', 'Genetec', 'Genie', 'Globus Infocom',
  'Godrej', 'Google Nest', 'Grandstream', 'Grundig', 'GW Security', 'GVision', 'Guardline', 'Guardeon',
  // H
  'Hanwha Vision', 'Hawk-I', 'Hi-Focus', 'HiLook', 'Hikvision', 'HikMicro', 'Hiseeu', 'Honeywell',
  'HOLOWITS', 'Homaxi', 'Hyundai', 'Hunt', 'HUNT Electronics', 'Helios',
  // I
  'i-PRO', 'IC Realtime', 'IDIS', 'Ikegami', 'Illustra', 'IMILAB', 'IMOU', 'Infinova', 'InVid',
  'Infiniti Optics', 'Inner Range', 'INSTAR', 'Intelbras', 'Interlogix', 'IQinVision',
  'IndigoVision', 'Imitech', 'iMege',
  // J
  'JVC', 'JVC Professional', 'Jennov', 'JideTech', 'Jide', 'Jooan', 'Jovision',
  // K
  'KBVision', 'Kasa', 'Kedacom', 'Kenik', 'KT&C', 'KJB Security', 'Kami', 'Kocom', 'Konica Minolta',
  // L
  'LaView', 'Legrand', 'LevelOne', 'LILIN', 'Linovision', 'Longse', 'Lorex', 'Luma', 'Luminys',
  'Lupus Electronics', 'LG', 'Lumenera', 'LTS', 'LiTokam',
  // M
  'March Networks', 'Matrix', 'Meari', 'Messoa', 'Merk', 'Merkury', 'Mibo', 'Milesight',
  'Mobotix', 'Montavue', 'Motorola Solutions', 'Moxa', 'Moxa Security', 'MVT', 'MuxLab', 'Mapesen',
  // N
  'Netatmo', 'Neutron', 'Night Owl', 'Nooie', 'NOVUS', 'Nuvico', 'Nuuo', 'NVT', 'NVT Phybridge',
  'Nitek', 'Norcon', 'NTC CCTV',
  // O
  'Oncam', 'OpenEye', 'Opgal', 'Optex', 'Orion', 'Optiview', 'ONVIF', 'Oxevision',
  // P
  'Panasonic', 'Panasonic i-PRO', 'Pelco', 'Pelco Sarix', 'Philips', 'Pixord', 'Pix-Link',
  'PLANET', 'Prama', 'Provision ISR', 'Pulse', 'PROBE',
  // Q
  'QNAP', 'Qubo', 'QuarkView', 'Qsee', 'Qolsys',
  // R
  'Reolink', 'Redvision', 'RVi', 'RVi Group', 'RIVA', 'Rhombus', 'Ring', 'Revodata', 'Rachio',
  'RVS Systems', 'Rover Systems',
  // S
  'Safire', 'Samsung Techwin', 'Sanyo', 'Santec', 'Scallop Imaging', 'Secureye', 'Sparsh',
  'Siemens', 'Sony', 'Speco Technologies', 'Sunell', 'Sunba', 'Swann', 'Siqura', 'Securitas',
  'Soliom', 'Srihome', 'Shelly', 'SimpliSafe', 'Somfy', 'Sonoff', 'Steinel', 'StarDot',
  'Shany', 'Securitron',
  // T
  'Tapo', 'Techage', 'Tenda', 'Tiandy', 'Toshiba', 'TP-Link', 'TRENDnet', 'TVT Digital',
  'Turing', 'TOGUARD', 'TKH Security', 'TRUEN', 'Thinkware', 'Takex', 'Trassir', 'Tamron',
  'Tokina', 'ToteVision',
  // U
  'Ubiquiti', 'Uniview', 'Uniarch', 'Unicam', 'Urmet', 'UDP', 'UTC', 'UNIX CCTV', 'Unitek',
  // V
  'Vanderbilt', 'Veilux', 'Verint', 'Verkada', 'Vicon', 'Videotec', 'Videonetics', 'Vivotek',
  'Vitek', 'Vivint', 'Vista', 'Vstarcam', 'Vikylin', 'Viewise', 'ViewZ', 'Visicom', 'VIGI',
  // W
  'Wansview', 'Weldex', 'WiZ', 'W Box', 'WiseNet', 'Wyze', 'Western Digital', 'Winic', 'Wuuk', 'Watchnet',
  // X
  'Xiaomi', 'Xeno', 'Xiongmai (XM)', 'X-Security', 'Xtralis',
  // Y
  'Yale', 'YI', 'Yudor', 'YOOSEE',
  // Z
  'Zavio', 'Zicom', 'ZKTeco', 'Zebronics', 'Zmodo', 'ZOSI', 'ZUMIMALL', 'Zenitel', 'ZUMI',
  // Royal Shield + Popular Indian & Global Series / Models
  'CP Plus', 'CP Plus InstOn', 'CP Plus Ezykam', 'CP Plus Ezykam+', 'CP Plus Guard+', 'CP Plus Indigo', 'CP Plus Orange',
  'EzCam', 'EZCam Pro', 'EzCam Cloud',
  'Royal Shield', 'Royal Shield Pro', 'Royal Shield DVR', 'Royal Shield NVR', 'Royal Enfield (Royal Shield)',
  'Hikvision ColorVu', 'Hikvision AcuSense', 'Dahua WizSense', 'Dahua Cooper',
  'Trueview', 'Prama India', 'Godrej Eve', 'Honeywell Impact', 'Matrix SATATYA',
  'Sparsh Securitas', 'Vantage Security', 'Adiance', 'eSSL Security',
  'Qubo Smart Cam', 'Airtel Xstream Cam', 'JioHome Cam', 'Mi Home', 'Realme Smart Cam',
  'Kent CamEye', 'Wipro Smart Cam', 'Havells Smart Cam', 'Zebronics Smart Cam',
  'Dericam', 'Sannce', 'Sv3c', 'Sricam', 'Imou Ranger', 'Imou Bullet', 'Uniview ColorHunter'
];

// Brand-specific RTSP / Snapshot / Port profiles
const PROFILES = {
  hikvision:  { rtsp: '/Streaming/Channels/101', sub: '/Streaming/Channels/102', snap: '/ISAPI/Streaming/channels/101/picture', ports: [80, 554, 8000], proto: 'SADP / ISAPI / ONVIF' },
  hilook:     { rtsp: '/Streaming/Channels/101', sub: '/Streaming/Channels/102', snap: '/ISAPI/Streaming/channels/101/picture', ports: [80, 554, 8000], proto: 'SADP / ONVIF' },
  ezviz:      { rtsp: '/h264_stream', sub: '/h264_stream', snap: '/ISAPI/Streaming/channels/101/picture', ports: [80, 554, 8000], proto: 'SADP / RTSP' },
  prama:      { rtsp: '/Streaming/Channels/101', sub: '/Streaming/Channels/102', snap: '/ISAPI/Streaming/channels/101/picture', ports: [80, 554, 8000], proto: 'SADP / ONVIF' },
  hikmicro:   { rtsp: '/Streaming/Channels/101', sub: '/Streaming/Channels/102', snap: '/ISAPI/Streaming/channels/101/picture', ports: [80, 554, 8000], proto: 'SADP / ISAPI' },
  safire:     { rtsp: '/Streaming/Channels/101', sub: '/Streaming/Channels/102', snap: '/ISAPI/Streaming/channels/101/picture', ports: [80, 554, 8000], proto: 'SADP / ONVIF' },
  annke:      { rtsp: '/h264Preview_01_main', sub: '/Streaming/Channels/102', snap: '/ISAPI/Streaming/channels/101/picture', ports: [80, 554, 8000], proto: 'SADP / ONVIF' },
  alibi:      { rtsp: '/Streaming/Channels/101', sub: '/Streaming/Channels/102', snap: '/ISAPI/Streaming/channels/101/picture', ports: [80, 554, 8000], proto: 'SADP / ONVIF' },
  lts:        { rtsp: '/Streaming/Channels/101', sub: '/Streaming/Channels/102', snap: '/ISAPI/Streaming/channels/101/picture', ports: [80, 554, 8000], proto: 'SADP / ONVIF' },
  dahua:      { rtsp: '/cam/realmonitor?channel=1&subtype=0', sub: '/cam/realmonitor?channel=1&subtype=1', snap: '/cgi-bin/snapshot.cgi?channel=1', ports: [80, 554, 37777], proto: 'DHIP / ONVIF' },
  'cp plus':  { rtsp: '/cam/realmonitor?channel=1&subtype=0', sub: '/cam/realmonitor?channel=1&subtype=1', snap: '/cgi-bin/snapshot.cgi?channel=1', ports: [80, 554, 37777], proto: 'DHIP / ONVIF' },
  imou:       { rtsp: '/cam/realmonitor?channel=1&subtype=0', sub: '/cam/realmonitor?channel=1&subtype=1', snap: '/cgi-bin/snapshot.cgi?channel=1', ports: [80, 554, 37777], proto: 'DHIP / ONVIF' },
  amcrest:    { rtsp: '/cam/realmonitor?channel=1&subtype=0', sub: '/cam/realmonitor?channel=1&subtype=1', snap: '/cgi-bin/snapshot.cgi?channel=1', ports: [80, 554, 37777], proto: 'DHIP / ONVIF' },
  lorex:      { rtsp: '/cam/realmonitor?channel=1&subtype=0', sub: '/cam/realmonitor?channel=1&subtype=1', snap: '/cgi-bin/snapshot.cgi?channel=1', ports: [80, 554, 37777], proto: 'DHIP / ONVIF' },
  kbvision:   { rtsp: '/cam/realmonitor?channel=1&subtype=0', sub: '/cam/realmonitor?channel=1&subtype=1', snap: '/cgi-bin/snapshot.cgi?channel=1', ports: [80, 554, 37777], proto: 'DHIP / ONVIF' },
  empiretech: { rtsp: '/cam/realmonitor?channel=1&subtype=0', sub: '/cam/realmonitor?channel=1&subtype=1', snap: '/cgi-bin/snapshot.cgi?channel=1', ports: [80, 554, 37777], proto: 'DHIP / ONVIF' },
  intelbras:  { rtsp: '/cam/realmonitor?channel=1&subtype=0', sub: '/cam/realmonitor?channel=1&subtype=1', snap: '/cgi-bin/snapshot.cgi?channel=1', ports: [80, 554, 37777], proto: 'DHIP / ONVIF' },
  axis:       { rtsp: '/axis-media/media.amp', sub: '/axis-media/media.amp?resolution=640x360', snap: '/axis-cgi/jpg/image.cgi', ports: [80, 443, 554], proto: 'ONVIF / SSDP' },
  hanwha:     { rtsp: '/profile2/media.smp', sub: '/profile1/media.smp', snap: '/stw-cgi/video.cgi?msubmenu=snapshot', ports: [80, 554], proto: 'ONVIF / SUNAPI' },
  wisenet:    { rtsp: '/profile2/media.smp', sub: '/profile1/media.smp', snap: '/stw-cgi/video.cgi?msubmenu=snapshot', ports: [80, 554], proto: 'ONVIF / SUNAPI' },
  samsung:    { rtsp: '/profile2/media.smp', sub: '/profile1/media.smp', snap: '/stw-cgi/video.cgi?msubmenu=snapshot', ports: [80, 554], proto: 'ONVIF / SUNAPI' },
  uniview:    { rtsp: '/media/video1', sub: '/media/video2', snap: '/LAPI/V1.0/Channels/1/Media/Snapshot', ports: [80, 554], proto: 'ONVIF / LAPI' },
  uniarch:    { rtsp: '/media/video1', sub: '/media/video2', snap: '/LAPI/V1.0/Channels/1/Media/Snapshot', ports: [80, 554], proto: 'ONVIF / LAPI' },
  reolink:    { rtsp: '/h264Preview_01_main', sub: '/h264Preview_01_sub', snap: '/cgi-bin/api.cgi?cmd=Snap&channel=0', ports: [80, 443, 554, 8000, 9000], proto: 'ONVIF / Baichuan' },
  tapo:       { rtsp: '/stream1', sub: '/stream2', snap: '', ports: [554, 2020, 8800], proto: 'ONVIF / RTSP' },
  vigi:       { rtsp: '/stream1', sub: '/stream2', snap: '', ports: [80, 554, 2020], proto: 'ONVIF / RTSP' },
  'tp-link':  { rtsp: '/stream1', sub: '/stream2', snap: '', ports: [80, 554, 2020], proto: 'ONVIF / RTSP' },
  bosch:      { rtsp: '/rtsp_tunnel?h26x=4&line=1', sub: '/rtsp_tunnel?h26x=4&line=2', snap: '/snap.jpg', ports: [80, 443, 554], proto: 'ONVIF / RCP+' },
  panasonic:  { rtsp: '/MediaInput/h264/stream_1', sub: '/MediaInput/h264/stream_2', snap: '/cgi-bin/camera?resolution=640', ports: [80, 554], proto: 'ONVIF / CGI' },
  'i-pro':    { rtsp: '/MediaInput/h264/stream_1', sub: '/MediaInput/h264/stream_2', snap: '/cgi-bin/camera?resolution=640', ports: [80, 554], proto: 'ONVIF / CGI' },
  pelco:      { rtsp: '/stream1', sub: '/stream2', snap: '/jpeg', ports: [80, 554], proto: 'ONVIF / Sarix' },
  avigilon:   { rtsp: '/defaultPrimary?streamType=u', sub: '/defaultSecondary?streamType=u', snap: '', ports: [80, 443, 554], proto: 'ONVIF / RTSP' },
  vivotek:    { rtsp: '/live.sdp', sub: '/live2.sdp', snap: '/cgi-bin/viewer/video.jpg', ports: [80, 554], proto: 'ONVIF / CGI' },
  foscam:     { rtsp: '/videoMain', sub: '/videoSub', snap: '/cgi-bin/CGIProxy.fcgi?cmd=snapPicture2', ports: [88, 554], proto: 'ONVIF / CGI' },
  xiongmai:   { rtsp: '/user=admin_password=_channel=1_stream=0.sdp', sub: '/user=admin_password=_channel=1_stream=1.sdp', snap: '', ports: [80, 554, 34567], proto: 'XM / ONVIF' },
  besder:     { rtsp: '/user=admin_password=_channel=1_stream=0.sdp', sub: '/user=admin_password=_channel=1_stream=1.sdp', snap: '', ports: [80, 554, 34567], proto: 'XM / ONVIF' },
  yoosee:     { rtsp: '/onvif1', sub: '/onvif2', snap: '', ports: [554, 5000], proto: 'ONVIF / RTSP' },
  vstarcam:   { rtsp: '/tcp/av0_0', sub: '/tcp/av0_1', snap: '/snapshot.cgi', ports: [81, 554, 10554], proto: 'ONVIF / RTSP' },
  ubiquiti:   { rtsp: '/s0', sub: '/s1', snap: '/snap.jpeg', ports: [80, 443, 554, 7447], proto: 'UniFi / RTSP' },
  tiandy:     { rtsp: '/video1', sub: '/video2', snap: '', ports: [80, 554, 3000], proto: 'ONVIF / RTSP' },
  tvt:        { rtsp: '/profile1', sub: '/profile2', snap: '', ports: [80, 554, 9008], proto: 'ONVIF / RTSP' },
  honeywell:  { rtsp: '/h264/ch1/main/av_stream', sub: '/h264/ch1/sub/av_stream', snap: '', ports: [80, 554], proto: 'ONVIF / RTSP' },
  milesight:  { rtsp: '/main', sub: '/sub', snap: '', ports: [80, 554], proto: 'ONVIF / RTSP' },
  mobotix:    { rtsp: '/mobotix.h264', sub: '/mobotix.mjpeg', snap: '/record/current.jpg', ports: [80, 443, 554], proto: 'ONVIF / MxPEG' },
  grandstream:{ rtsp: '/0', sub: '/4', snap: '/snapshot/view0.jpg', ports: [80, 554], proto: 'ONVIF / RTSP' },
  godrej:     { rtsp: '/Streaming/Channels/101', sub: '/cam/realmonitor?channel=1&subtype=1', snap: '', ports: [80, 554, 8000, 37777], proto: 'ONVIF / RTSP' },
  qubo:       { rtsp: '/stream1', sub: '/stream2', snap: '', ports: [554, 8899], proto: 'ONVIF / RTSP' },
  secureye:   { rtsp: '/stream1', sub: '/stream2', snap: '', ports: [80, 554, 34567], proto: 'ONVIF / XM' },
  sparsh:     { rtsp: '/profile1', sub: '/profile2', snap: '', ports: [80, 554], proto: 'ONVIF / RTSP' },
  zkteco:     { rtsp: '/ch01/0', sub: '/ch01/1', snap: '', ports: [80, 554, 4370], proto: 'ONVIF / ZK' },
  matrix:     { rtsp: '/unicast/c1/s0/live', sub: '/unicast/c1/s1/live', snap: '', ports: [80, 554], proto: 'ONVIF / COSEC' },
  tenda:      { rtsp: '/profile0', sub: '/profile1', snap: '', ports: [80, 554], proto: 'ONVIF / RTSP' },
  'd-link':   { rtsp: '/play1.sdp', sub: '/play2.sdp', snap: '/image/jpeg.cgi', ports: [80, 554], proto: 'ONVIF / RTSP' },
  sony:       { rtsp: '/media/video1', sub: '/media/video2', snap: '/oneshotimage.jpg', ports: [80, 554], proto: 'ONVIF / RTSP' },
  srihome:    { rtsp: '/onvif1', sub: '/onvif2', snap: '', ports: [554, 8899], proto: 'ONVIF / RTSP' },
  swann:      { rtsp: '/ch01/0', sub: '/ch01/1', snap: '', ports: [80, 554, 9000], proto: 'ONVIF / RTSP' },
  xiaomi:     { rtsp: '/live/ch00_0', sub: '/live/ch00_1', snap: '', ports: [554, 8554], proto: 'RTSP / ONVIF' },
  zosi:       { rtsp: '/h264Preview_01_main', sub: '/h264Preview_01_sub', snap: '', ports: [80, 554], proto: 'ONVIF / RTSP' },
  provision:  { rtsp: '/profile1', sub: '/profile2', snap: '', ports: [80, 554], proto: 'ONVIF / RTSP' },
  'royal shield': { rtsp: '/cam/realmonitor?channel=1&subtype=0', sub: '/cam/realmonitor?channel=1&subtype=1', snap: '/cgi-bin/snapshot.cgi?channel=1', ports: [80, 554, 8899, 34567, 37777], proto: 'ONVIF / XM / DHIP' },
  'royal enfield': { rtsp: '/cam/realmonitor?channel=1&subtype=0', sub: '/cam/realmonitor?channel=1&subtype=1', snap: '/cgi-bin/snapshot.cgi?channel=1', ports: [80, 554, 8899, 34567, 37777], proto: 'ONVIF / XM / DHIP' },
  trueview:   { rtsp: '/onvif1', sub: '/onvif2', snap: '', ports: [80, 554, 8899, 34567], proto: 'ONVIF / RTSP' },
  vantage:    { rtsp: '/Streaming/Channels/101', sub: '/Streaming/Channels/102', snap: '', ports: [80, 554, 8000, 8899], proto: 'ONVIF / RTSP' },
  essl:       { rtsp: '/ch01/0', sub: '/ch01/1', snap: '', ports: [80, 554, 4370], proto: 'ONVIF / RTSP' },
  adiance:    { rtsp: '/cam/realmonitor?channel=1&subtype=0', sub: '/cam/realmonitor?channel=1&subtype=1', snap: '', ports: [80, 554, 37777], proto: 'ONVIF / RTSP' },
  sricam:     { rtsp: '/onvif1', sub: '/onvif2', snap: '', ports: [554, 8899], proto: 'ONVIF / RTSP' },
  dericam:    { rtsp: '/videoMain', sub: '/videoSub', snap: '', ports: [80, 554], proto: 'ONVIF / RTSP' },
  sannce:     { rtsp: '/Streaming/Channels/101', sub: '/Streaming/Channels/102', snap: '', ports: [80, 554, 8000], proto: 'ONVIF / RTSP' },
  sv3c:       { rtsp: '/11', sub: '/12', snap: '', ports: [80, 554], proto: 'ONVIF / RTSP' },
  '2n':       { rtsp: '/api/camera/snapshot', sub: '/api/camera/snapshot', snap: '/api/camera/snapshot?width=640&height=480', ports: [80, 443, 554], proto: 'ONVIF / HTTP' }
};

function getProfile(name) {
  const low = name.toLowerCase();
  for (const [k, p] of Object.entries(PROFILES)) {
    if (low.includes(k)) return p;
  }
  return { rtsp: '/stream1', sub: '/stream2', snap: '', ports: [80, 554, 8899], proto: 'ONVIF / RTSP' };
}

// Deduplicate while preserving alphabetical order
const seen = new Set();
const BRANDS = [];
for (const name of RAW_BRANDS) {
  const key = name.trim().toLowerCase();
  if (!key || seen.has(key)) continue;
  seen.add(key);
  const prof = getProfile(name);
  BRANDS.push({ name: name.trim(), ...prof });
}

// Expanded MAC OUI Vendor Lookup (Cameras + Routers + Phones + PCs + Printers)
const OUI_DB = [
  // Hikvision / HiLook / EZVIZ / Prama
  ['00:12:12','Hikvision','camera'],['08:A1:89','Hikvision','camera'],['18:68:CB','Hikvision','camera'],
  ['28:57:BE','Hikvision','camera'],['44:19:B6','Hikvision','camera'],['4C:BD:8F','Hikvision','camera'],
  ['54:C4:15','Hikvision','camera'],['58:03:FB','Hikvision','camera'],['68:6D:BC','Hikvision','camera'],
  ['80:7C:62','Hikvision','camera'],['84:9A:40','Hikvision','camera'],['A4:14:37','Hikvision','camera'],
  ['BC:AD:28','Hikvision','camera'],['C0:56:E3','Hikvision','camera'],['C4:2F:90','Hikvision','camera'],
  ['D4:E8:53','Hikvision','camera'],['DC:07:F8','Hikvision','camera'],['E0:BA:AD','Hikvision','camera'],
  ['2C:A5:9C','EZVIZ / Hikvision','camera'],['88:DE:39','Hikvision','camera'],
  ['10:12:FB','Hikvision','camera'],['04:03:12','Hikvision','camera'],['08:3B:C1','Hikvision','camera'],
  ['0C:75:D2','Hikvision','camera'],['14:2F:FD','Hikvision','camera'],['18:80:25','Hikvision','camera'],
  ['24:0F:9B','Hikvision','camera'],['24:28:FD','Hikvision','camera'],['34:09:62','Hikvision','camera'],
  ['40:AC:BF','Hikvision','camera'],['48:78:5E','Hikvision','camera'],['4C:F5:DC','Hikvision','camera'],
  ['50:E5:38','Hikvision','camera'],['54:8C:81','Hikvision','camera'],['64:DB:8B','Hikvision','camera'],
  ['74:3F:C2','Hikvision','camera'],['80:BE:AF','Hikvision','camera'],['8C:E7:48','Hikvision','camera'],
  ['94:E1:AC','Hikvision','camera'],['98:DF:82','Hikvision','camera'],['A0:FF:0C','Hikvision','camera'],
  ['AC:B9:2F','Hikvision','camera'],['B4:A3:82','Hikvision','camera'],['C0:6D:ED','Hikvision','camera'],
  ['C8:A7:02','Hikvision','camera'],['D4:32:60','Hikvision','camera'],['E8:A0:ED','Hikvision','camera'],
  ['EC:A9:71','Hikvision','camera'],['F4:03:2A','Hikvision','camera'],['FC:9F:FD','Hikvision','camera'],
  // Dahua / CP Plus / IMOU / Amcrest / Lorex
  ['14:A7:8B','Dahua / CP Plus','camera'],['38:AF:29','Dahua / CP Plus','camera'],['3C:EF:8C','Dahua / CP Plus','camera'],
  ['40:9F:38','Dahua / CP Plus','camera'],['4C:11:BF','Dahua / CP Plus','camera'],['64:DB:8B','Dahua / CP Plus','camera'],
  ['90:02:A9','Dahua / CP Plus','camera'],['A0:BD:1D','Dahua / CP Plus','camera'],['B0:41:1D','Dahua / CP Plus','camera'],
  ['E0:50:8B','Dahua / CP Plus','camera'],['FC:5F:49','Dahua / CP Plus','camera'],['00:1A:3F','Dahua / CP Plus','camera'],
  ['E4:24:6C','Dahua / CP Plus','camera'],['D4:43:0E','Dahua / CP Plus','camera'],['F8:CE:07','Dahua / CP Plus','camera'],
  // Uniview / Uniarch
  ['48:EA:63','Uniview (UNV)','camera'],['6C:F1:7E','Uniview (UNV)','camera'],['C4:79:05','Uniview (UNV)','camera'],
  // Axis / Bosch / Hanwha / Panasonic / Pelco / Vivotek / Reolink / Mobotix / Grandstream
  ['00:40:8C','Axis','camera'],['AC:CC:8E','Axis','camera'],['B8:A4:4F','Axis','camera'],
  ['00:07:5F','Bosch','camera'],['00:10:17','Bosch','camera'],
  ['00:09:18','Hanwha / WiseNet','camera'],['00:16:6C','Hanwha / Samsung','camera'],['E4:30:22','Hanwha Vision','camera'],
  ['00:02:D1','Vivotek','camera'],['00:1B:63','Apple','phone'],['28:CF:DA','Apple','phone'],
  ['00:01:D1','Coherent / Pelco','camera'],['00:04:7D','Pelco','camera'],
  ['EC:71:DB','Reolink','camera'],['9C:8E:CD','Amcrest','camera'],
  ['00:03:C5','Mobotix','camera'],['00:0B:82','Grandstream','camera'],['00:0F:7C','ACTi','camera'],
  ['00:12:3F','Honeywell','camera'],['00:18:AE','TVT Digital','nvr'],['00:12:41','ZKTeco','iot'],
  ['00:12:16','IC Realtime','camera'],['00:0E:53','AVTech','camera'],['00:19:BA','Brickcom','camera'],
  ['00:26:B8','2N','camera'],['7C:DD:90','TP-Link / Tapo','camera'],['B0:A7:B9','TP-Link / Tapo','camera'],
  ['18:E8:29','Ubiquiti','router'],['24:A4:3C','Ubiquiti','router'],['78:8A:20','Ubiquiti','router'],
  // Phones / PCs / Routers / Printers
  ['3C:15:C2','Apple','phone'],['A4:5E:60','Apple','phone'],['F0:18:98','Apple','phone'],
  ['28:39:5E','Samsung','phone'],['78:47:1D','Samsung','phone'],['D0:22:BE','Samsung','phone'],
  ['0C:1D:AF','Xiaomi / Redmi','phone'],['28:6C:07','Xiaomi / Redmi','phone'],['64:09:80','Xiaomi / Redmi','phone'],
  ['7C:1D:D9','Xiaomi / Redmi','phone'],['F4:8B:32','Xiaomi / Redmi','phone'],
  ['A4:50:46','OnePlus','phone'],['94:65:2D','OnePlus','phone'],['1C:4B:D6','Realme / Oppo','phone'],['E8:BB:A8','Vivo','phone'],
  ['14:DD:A9','TP-Link','router'],['50:C7:BF','TP-Link','router'],['60:E3:27','TP-Link','router'],['98:DA:C4','TP-Link','router'],
  ['B0:BE:76','TP-Link','router'],['C0:25:E9','TP-Link','router'],['E8:48:B8','TP-Link','router'],
  ['1C:7E:E5','D-Link','router'],['28:10:7B','D-Link','router'],['B8:A3:86','D-Link','router'],
  ['04:95:E6','Tenda','router'],['C8:3A:35','Tenda','router'],['00:1E:13','Cisco','router'],['64:00:F1','Cisco','router'],
  ['B8:27:EB','Raspberry Pi','pc'],['DC:A6:32','Raspberry Pi','pc'],
  ['24:0A:C4','Espressif (IoT)','iot'],['30:AE:A4','Espressif (IoT)','iot'],['A4:CF:12','Espressif (IoT)','iot'],
  ['18:03:73','Dell','pc'],['3C:97:0E','Lenovo','pc'],['D4:3D:7E','Intel','pc'],['AC:2B:6E','Intel','pc'],
  ['3C:D9:2B','HP','printer'],['A0:B3:CC','HP','pc'],['00:26:AB','Epson','printer'],['00:1E:8F','Canon','printer'],
  ['00:80:77','Brother','printer'],['00:E0:4C','Realtek','pc']
];

const SCAN_PORTS = [
  80, 81, 88, 443, 554, 1935, 2020, 3000, 3702, 5000, 7447,
  8000, 8080, 8081, 8554, 8800, 8899, 9000, 9008, 9100, 10554, 34567, 37777, 22, 445
];

function matchBrandName(text) {
  const low = String(text || '').toLowerCase();
  if (!low) return '';
  for (const b of BRANDS) {
    if (b.name.length < 3) continue;
    if (low.includes(b.name.toLowerCase())) return b.name;
  }
  return '';
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { BRANDS, OUI_DB, SCAN_PORTS, matchBrandName, getProfile };
}
if (typeof window !== 'undefined') {
  window.AP_BRANDS_DB = { BRANDS, OUI_DB, SCAN_PORTS, matchBrandName, getProfile };
  window.CAMERA_BRANDS = BRANDS;
}
