/*
 * Road distances between Bengaluru and the places people book most, with the towns on the way. Used when Google can't
 * measure a trip (no key, or Google is down), so customers still see a fare and the route.
 *
 * The km are from central Bengaluru to the centre of each place by the usual highway, checked against several travel
 * sites on 12 December 2026 and rounded. They are always shown as "About N km", and the team confirms the fare with
 * the exact pickup address. Places where those sites disagreed too much (Sabarimala, for one) are left out on purpose:
 * no fare is better than a wrong one.
 */

export interface Town { name: string; lat: number; lng: number; /** Worth naming on the map and in "Via …". */ main?: boolean }

const t = (name: string, lat: number, lng: number, main = false): Town => ({ name, lat, lng, ...(main && { main }) });

/** Town centres along the highways. Keys are used by DESTINATIONS below. */
export const TOWNS: Record<string, Town> = {
  bengaluru: t("Bengaluru", 12.9716, 77.5946, true),
  // South and east: Hosur Road, then Chennai, Puducherry and Salem
  hosur: t("Hosur", 12.7409, 77.8253), krishnagiri: t("Krishnagiri", 12.5186, 78.2137, true), vaniyambadi: t("Vaniyambadi", 12.6825, 78.6167),
  vellore: t("Vellore", 12.9165, 79.1325, true), kanchipuram: t("Kanchipuram", 12.8342, 79.7036, true), sriperumbudur: t("Sriperumbudur", 12.9675, 79.9419),
  chennai: t("Chennai", 13.0827, 80.2707), chengalpattu: t("Chengalpattu", 12.6819, 79.9888), mahabalipuram: t("Mahabalipuram", 12.6208, 80.1945),
  yelagiri: t("Yelagiri", 12.5782, 78.6389), tiruvannamalai: t("Tiruvannamalai", 12.2253, 79.0747, true), gingee: t("Gingee", 12.2529, 79.4174),
  puducherry: t("Puducherry", 11.9416, 79.8083),
  dharmapuri: t("Dharmapuri", 12.1211, 78.1582, true), rayakottai: t("Rayakottai", 12.516, 78.035), palacode: t("Palacode", 12.306, 78.071, true), pennagaram: t("Pennagaram", 12.1336, 77.8958), hogenakkal: t("Hogenakkal", 12.1189, 77.7744),
  salem: t("Salem", 11.6643, 78.146, true), yercaud: t("Yercaud", 11.7748, 78.2097),
  namakkal: t("Namakkal", 11.2189, 78.1674, true), karur: t("Karur", 10.9601, 78.0766), dindigul: t("Dindigul", 10.3673, 77.9803, true),
  batlagundu: t("Batlagundu", 10.1632, 77.7587), kodaikanal: t("Kodaikanal", 10.2381, 77.4892), madurai: t("Madurai", 9.9252, 78.1198, true),
  kovilpatti: t("Kovilpatti", 9.1727, 77.8714), tirunelveli: t("Tirunelveli", 8.7139, 77.7567, true), kanyakumari: t("Kanyakumari", 8.0883, 77.5385),
  trichy: t("Tiruchirappalli", 10.7905, 78.7047, true), thanjavur: t("Thanjavur", 10.787, 79.1378), pudukkottai: t("Pudukkottai", 10.3797, 78.8208),
  ramanathapuram: t("Ramanathapuram", 9.3639, 78.8395, true), rameswaram: t("Rameswaram", 9.2876, 79.3129),
  // West of Salem: Coimbatore, Kochi and Munnar
  bhavani: t("Bhavani", 11.445, 77.683), avinashi: t("Avinashi", 11.193, 77.2686), coimbatore: t("Coimbatore", 11.0168, 76.9558, true),
  palakkad: t("Palakkad", 10.7867, 76.6548, true), thrissur: t("Thrissur", 10.5276, 76.2144, true), kochi: t("Kochi", 9.9816, 76.2999),
  dharapuram: t("Dharapuram", 10.7364, 77.5323), udumalpet: t("Udumalaipettai", 10.5886, 77.2477, true), marayoor: t("Marayoor", 10.2763, 77.1615), munnar: t("Munnar", 10.0889, 77.0595),
  // Mysuru road: Coorg, Ooty, Wayanad and Kozhikode
  ramanagara: t("Ramanagara", 12.7159, 77.281), mandya: t("Mandya", 12.5218, 76.8951, true), srirangapatna: t("Srirangapatna", 12.4181, 76.6947), mysuru: t("Mysuru", 12.2958, 76.6394, true),
  malavalli: t("Malavalli", 12.3869, 77.0605), kanakapura: t("Kanakapura", 12.5462, 77.4199, true), shivanasamudra: t("Shivanasamudra", 12.2939, 77.1681), talakadu: t("Talakadu", 12.1883, 77.0308),
  hunsur: t("Hunsur", 12.3036, 76.2927), kushalnagar: t("Kushalnagar", 12.4575, 75.9596, true), madikeri: t("Madikeri (Coorg)", 12.4244, 75.7382),
  nanjangud: t("Nanjangud", 12.1172, 76.6836), gundlupet: t("Gundlupet", 11.8083, 76.6906, true), bandipur: t("Bandipur", 11.6666, 76.629), gudalur: t("Gudalur", 11.503, 76.4917),
  ooty: t("Ooty", 11.4102, 76.695), coonoor: t("Coonoor", 11.353, 76.7959), bathery: t("Sulthan Bathery", 11.6634, 76.257, true), kalpetta: t("Wayanad (Kalpetta)", 11.6087, 76.0834),
  thamarassery: t("Thamarassery", 11.4147, 75.9396), kozhikode: t("Kozhikode", 11.2588, 75.7804), nilambur: t("Nilambur", 11.2766, 76.2254, true), perinthalmanna: t("Perinthalmanna", 10.9764, 76.2258), guruvayur: t("Guruvayur", 10.5946, 76.0403),
  // Hassan road: Sakleshpur, Chikkamagaluru, Dharmasthala and Mangaluru
  nelamangala: t("Nelamangala", 13.0976, 77.3939), kunigal: t("Kunigal", 13.0235, 77.0253), channarayapatna: t("Channarayapatna", 12.9063, 76.3877, true), shravanabelagola: t("Shravanabelagola", 12.8577, 76.4847),
  hassan: t("Hassan", 13.0072, 76.0962, true), halebidu: t("Halebidu", 13.2157, 75.9942), belur: t("Belur", 13.1623, 75.8679, true), chikkamagaluru: t("Chikkamagaluru", 13.3161, 75.772), balehonnur: t("Balehonnur", 13.3494, 75.4602), sringeri: t("Sringeri", 13.4198, 75.2567),
  sakleshpur: t("Sakleshpur", 12.944, 75.7867, true), gundya: t("Gundya", 12.8358, 75.5767), subramanya: t("Kukke Subramanya", 12.6636, 75.6156), dharmasthala: t("Dharmasthala", 12.9481, 75.3803), bantwal: t("Bantwal", 12.8906, 75.0347), mangaluru: t("Mangaluru", 12.9141, 74.856, true), udupi: t("Udupi", 13.3409, 74.7421),
  // Tumakuru road: Hampi, Shivamogga, Hubballi, Goa and the Karnataka coast
  tumakuru: t("Tumakuru", 13.3392, 77.1017, true), sira: t("Sira", 13.7413, 76.9043), chitradurga: t("Chitradurga", 14.2251, 76.398, true), hosapete: t("Hosapete", 15.2689, 76.3909, true), hampi: t("Hampi", 15.335, 76.46),
  tiptur: t("Tiptur", 13.2563, 76.4777), arsikere: t("Arsikere", 13.3138, 76.2571, true), kadur: t("Kadur", 13.5529, 76.0115), bhadravathi: t("Bhadravathi", 13.8484, 75.705), shivamogga: t("Shivamogga", 13.9299, 75.5681, true), sagara: t("Sagara", 14.1645, 75.0295), jog: t("Jog Falls", 14.2294, 74.8125),
  honnavar: t("Honnavar", 14.2799, 74.4439), murudeshwar: t("Murudeshwar", 14.0943, 74.4845), gokarna: t("Gokarna", 14.5479, 74.3188), kumta: t("Kumta", 14.4254, 74.418),
  davanagere: t("Davanagere", 14.4644, 75.9218, true), haveri: t("Haveri", 14.7951, 75.3991), sirsi: t("Sirsi", 14.6195, 74.8354, true), hubballi: t("Hubballi", 15.3647, 75.124, true), dharwad: t("Dharwad", 15.4589, 75.0078), ramnagar: t("Ramnagar", 15.4303, 74.4907), goa: t("Panaji (Goa)", 15.4909, 73.8278),
  // Ballari road: Nandi Hills, Puttaparthi, Kurnool and Hyderabad
  devanahalli: t("Devanahalli", 13.2473, 77.7119), nandi: t("Nandi Hills", 13.3702, 77.6835), chikkaballapura: t("Chikkaballapura", 13.4355, 77.7315, true), bagepalli: t("Bagepalli", 13.7837, 77.7936), lepakshi: t("Lepakshi", 13.8041, 77.6092),
  gorantla: t("Gorantla", 13.989, 77.77), penukonda: t("Penukonda", 14.0852, 77.5959), puttaparthi: t("Puttaparthi", 14.1652, 77.8117), anantapur: t("Anantapur", 14.6819, 77.6006, true), gooty: t("Gooty", 15.1205, 77.6342), kurnool: t("Kurnool", 15.8281, 78.0373, true),
  jadcherla: t("Jadcherla", 16.7666, 78.1344), hyderabad: t("Hyderabad", 17.385, 78.4867), guntakal: t("Guntakal", 15.1674, 77.3736), adoni: t("Adoni", 15.6322, 77.2728, true), mantralayam: t("Mantralayam", 15.9416, 77.4281),
  // Old Madras road: Tirupati and Horsley Hills
  hoskote: t("Hoskote", 13.0707, 77.7981), kolar: t("Kolar", 13.1362, 78.1291, true), mulbagal: t("Mulbagal", 13.1634, 78.3935), chittoor: t("Chittoor", 13.2172, 79.1003, true), tirupati: t("Tirupati", 13.6288, 79.4192),
  chintamani: t("Chintamani", 13.4012, 78.0551, true), madanapalle: t("Madanapalle", 13.5503, 78.5029), horsley: t("Horsley Hills", 13.6604, 78.3986),
};

/** Where a trip can go: town, km from central Bengaluru, towns on the way, and the names people type for it. */
const DESTINATIONS: [to: string, km: number, via: string, names: string][] = [
  ["hosur", 40, "", "hosur"],
  ["krishnagiri", 92, "hosur", "krishnagiri"],
  ["vellore", 205, "hosur krishnagiri vaniyambadi", "vellore"],
  ["kanchipuram", 275, "hosur krishnagiri vaniyambadi vellore", "kanchipuram|kancheepuram|kanchi"],
  ["chennai", 341, "hosur krishnagiri vaniyambadi vellore kanchipuram sriperumbudur", "chennai|madras"],
  ["mahabalipuram", 340, "hosur krishnagiri vaniyambadi vellore kanchipuram chengalpattu", "mahabalipuram|mamallapuram"],
  ["yelagiri", 165, "hosur krishnagiri", "yelagiri|yelagiri hills"],
  ["tiruvannamalai", 205, "hosur krishnagiri", "tiruvannamalai|thiruvannamalai|arunachala|arunachalam"],
  ["puducherry", 310, "hosur krishnagiri tiruvannamalai gingee", "puducherry|pondicherry|pondy|auroville"],
  ["hogenakkal", 145, "hosur rayakottai palacode pennagaram", "hogenakkal|hogenakal"],
  ["salem", 205, "hosur krishnagiri dharmapuri", "salem"],
  ["yercaud", 230, "hosur krishnagiri dharmapuri salem", "yercaud"],
  ["trichy", 345, "hosur krishnagiri dharmapuri salem namakkal", "tiruchirappalli|tiruchirapalli|trichy|srirangam"],
  ["thanjavur", 400, "hosur krishnagiri dharmapuri salem namakkal trichy", "thanjavur|tanjore"],
  ["rameswaram", 560, "hosur krishnagiri dharmapuri salem namakkal trichy pudukkottai ramanathapuram", "rameswaram|rameshwaram|dhanushkodi"],
  ["kodaikanal", 465, "hosur krishnagiri dharmapuri salem namakkal karur dindigul batlagundu", "kodaikanal|kodai"],
  ["madurai", 435, "hosur krishnagiri dharmapuri salem namakkal karur dindigul", "madurai"],
  ["kanyakumari", 680, "hosur krishnagiri dharmapuri salem namakkal karur dindigul madurai kovilpatti tirunelveli", "kanyakumari|kanniyakumari|cape comorin"],
  ["coimbatore", 365, "hosur krishnagiri dharmapuri salem bhavani avinashi", "coimbatore|kovai"],
  ["palakkad", 415, "hosur krishnagiri dharmapuri salem bhavani avinashi coimbatore", "palakkad|palghat"],
  ["thrissur", 480, "hosur krishnagiri dharmapuri salem bhavani avinashi coimbatore palakkad", "thrissur|trichur"],
  ["kochi", 545, "hosur krishnagiri dharmapuri salem bhavani avinashi coimbatore palakkad thrissur", "kochi|cochin|ernakulam"],
  ["munnar", 476, "hosur krishnagiri dharmapuri salem bhavani dharapuram udumalpet marayoor", "munnar"],
  ["srirangapatna", 125, "ramanagara mandya", "srirangapatna|srirangapattana|srirangapatnam"],
  ["mysuru", 145, "ramanagara mandya srirangapatna", "mysuru|mysore"],
  ["shivanasamudra", 130, "kanakapura malavalli", "shivanasamudra|shivanasamudram|shivanasamudra falls"],
  ["talakadu", 135, "kanakapura malavalli", "talakadu|talakad"],
  ["kushalnagar", 235, "ramanagara mandya srirangapatna mysuru hunsur", "kushalnagar|kushalnagara|bylakuppe"],
  ["madikeri", 265, "ramanagara mandya srirangapatna mysuru hunsur kushalnagar", "coorg|madikeri|kodagu|mercara"],
  ["bandipur", 220, "ramanagara mandya srirangapatna mysuru nanjangud gundlupet", "bandipur"],
  ["ooty", 270, "ramanagara mandya srirangapatna mysuru nanjangud gundlupet bandipur gudalur", "ooty|udhagamandalam|ootacamund"],
  ["coonoor", 288, "ramanagara mandya srirangapatna mysuru nanjangud gundlupet bandipur gudalur ooty", "coonoor"],
  ["kalpetta", 280, "ramanagara mandya srirangapatna mysuru nanjangud gundlupet bathery", "wayanad|kalpetta|vythiri|wayanaad"],
  ["kozhikode", 355, "ramanagara mandya srirangapatna mysuru nanjangud gundlupet bathery kalpetta thamarassery", "kozhikode|calicut"],
  ["guruvayur", 400, "ramanagara mandya srirangapatna mysuru nanjangud gundlupet gudalur nilambur perinthalmanna", "guruvayur|guruvayoor"],
  ["shravanabelagola", 140, "nelamangala kunigal", "shravanabelagola|shravanabelgola"],
  ["hassan", 182, "nelamangala kunigal channarayapatna", "hassan"],
  ["halebidu", 212, "nelamangala kunigal channarayapatna hassan", "halebidu|halebid|halebeedu"],
  ["belur", 220, "nelamangala kunigal channarayapatna hassan", "belur"],
  ["chikkamagaluru", 245, "nelamangala kunigal channarayapatna hassan belur", "chikkamagaluru|chikmagalur|chikmagaluru|chickmagalur"],
  ["sringeri", 325, "nelamangala kunigal channarayapatna hassan belur chikkamagaluru balehonnur", "sringeri|shringeri"],
  ["sakleshpur", 222, "nelamangala kunigal channarayapatna hassan", "sakleshpur|sakleshpura|sakaleshpura|sakaleshpur"],
  ["subramanya", 278, "nelamangala kunigal channarayapatna hassan sakleshpur gundya", "kukke|subramanya|kukke subramanya"],
  ["dharmasthala", 297, "nelamangala kunigal channarayapatna hassan sakleshpur gundya", "dharmasthala|dharmastala"],
  ["mangaluru", 350, "nelamangala kunigal channarayapatna hassan sakleshpur gundya bantwal", "mangaluru|mangalore"],
  ["udupi", 400, "nelamangala kunigal channarayapatna hassan sakleshpur gundya bantwal mangaluru", "udupi|malpe|manipal"],
  ["tumakuru", 72, "nelamangala", "tumakuru|tumkur"],
  ["chitradurga", 200, "nelamangala tumakuru sira", "chitradurga"],
  ["hampi", 342, "nelamangala tumakuru sira chitradurga hosapete", "hampi|hosapete|hospet"],
  ["davanagere", 263, "nelamangala tumakuru sira chitradurga", "davanagere|davangere"],
  ["hubballi", 410, "nelamangala tumakuru sira chitradurga davanagere haveri", "hubballi|hubli"],
  ["goa", 565, "nelamangala tumakuru sira chitradurga davanagere haveri hubballi dharwad ramnagar", "goa|panaji|panjim"],
  ["gokarna", 485, "nelamangala tumakuru sira chitradurga davanagere haveri sirsi kumta", "gokarna|gokarn"],
  ["shivamogga", 300, "nelamangala tumakuru tiptur arsikere kadur bhadravathi", "shivamogga|shimoga"],
  ["jog", 400, "nelamangala tumakuru tiptur arsikere kadur bhadravathi shivamogga sagara", "jog falls|jogfalls"],
  ["murudeshwar", 470, "nelamangala tumakuru tiptur arsikere kadur bhadravathi shivamogga sagara jog honnavar", "murudeshwar|murudeshwara|murdeshwar"],
  ["nandi", 61, "devanahalli", "nandi hills|nandi betta|nandi hill"],
  ["chikkaballapura", 60, "devanahalli", "chikkaballapura|chikkaballapur|chikballapur"],
  ["lepakshi", 122, "devanahalli chikkaballapura bagepalli", "lepakshi"],
  ["puttaparthi", 155, "devanahalli chikkaballapura bagepalli gorantla", "puttaparthi|puttaparthy"],
  ["kurnool", 360, "devanahalli chikkaballapura bagepalli penukonda anantapur gooty", "kurnool"],
  ["hyderabad", 570, "devanahalli chikkaballapura bagepalli penukonda anantapur gooty kurnool jadcherla", "hyderabad|secunderabad"],
  ["mantralayam", 370, "devanahalli chikkaballapura bagepalli penukonda anantapur guntakal adoni", "mantralayam|mantralaya"],
  ["kolar", 68, "hoskote", "kolar(?! gold)"],
  ["chittoor", 182, "hoskote kolar mulbagal", "chittoor"],
  ["tirupati", 250, "hoskote kolar mulbagal chittoor", "tirupati|tirumala|tirupathi"],
  ["horsley", 155, "hoskote chintamani madanapalle", "horsley hills|horsley hill|horsleyhills"],
];

/** Goes with every distance from this table, because the trip is measured from the city and not the exact address. */
export const TABLE_DISTANCE_NOTE = "Distance measured from the centre of Bengaluru. We confirm it with your exact pickup point.";

export interface TableRoute { km: number; /** From the pickup end to the drop end. */ stops: Town[] }

/**
 * City places typed without the word Bengaluru. A place that isn't recognised gets no fare from this table, so a
 * missing area costs a phone call and never a wrong price.
 */
const CITY = new RegExp(String.raw`\b(bengaluru|bangalore|blr|kempegowda|majestic|mg road|koramangala|indiranagar|whitefield|electronic city|hsr layout|btm layout|jayanagar|jp nagar|marathahalli|hebbal|yelahanka|banashankari|basavanagudi|rajajinagar|malleshwaram|malleswaram|bellandur|sarjapur road|bannerghatta|yeshwanthpur|yeshwantpur|yesvantpur|vijayanagar|nagarbhavi|kengeri|rr nagar|rajarajeshwari nagar|kr puram|krishnarajapuram|domlur|ulsoor|halasuru|shivajinagar|frazer town|kalyan nagar|kammanahalli|hennur|thanisandra|jalahalli|peenya|dasarahalli|mathikere|sadashivanagar|richmond town|silk board|bommanahalli|begur|hulimavu|uttarahalli|padmanabhanagar|brookefield|mahadevapura|varthur|hoodi|cv raman nagar|old airport road|devanahalli airport)\b`, "i");

/** A place inside Bengaluru: an area, a landmark, or any address that names the city. */
export const inBengaluru = (label: string) => CITY.test(label);

/** "Mysore Road" or "Hosur Main Road" is a street, so a place name followed by one of these words doesn't count. */
const STREET = String.raw`(?!\s+(?:main\s+)?(?:road|rd|street|st|cross|layout|circle|highway|nagar|colony|bank|cafe|hotel|hospitals?)\b)`;
const placeIn = (label: string) => DESTINATIONS.filter(([, , , names]) => new RegExp(String.raw`\b(?:${names})\b${STREET}`, "i").test(label));

/** The trip between central Bengaluru and a known place, in either direction. Null when either end isn't recognised. */
export function tableRoute(from: string, to: string): TableRoute | null {
  const [out, back] = [CITY.test(from) && !CITY.test(to), CITY.test(to) && !CITY.test(from)];
  if (!out && !back) return null;
  const found = placeIn(out ? to : from);
  // Two different places in one address ("Ooty and Coonoor") say nothing certain about the distance.
  const [match] = found;
  if (!match || found.length > 1) return null;
  const [key, km, via] = match;
  const stops = ["bengaluru", ...via.split(" ").filter(Boolean), key].map((k) => TOWNS[k]!);
  return { km, stops: out ? stops : stops.reverse() };
}

/** Every stretch of highway in the table once, for the pale roads behind a drawn route. */
export const ROAD_NETWORK: [Town, Town][] = (() => {
  const seen = new Map<string, [Town, Town]>();
  for (const [key, , via] of DESTINATIONS) {
    const keys = ["bengaluru", ...via.split(" ").filter(Boolean), key];
    for (let i = 1; i < keys.length; i++) {
      const id = [keys[i - 1]!, keys[i]!].sort().join(" ");
      if (!seen.has(id)) seen.set(id, [TOWNS[keys[i - 1]!]!, TOWNS[keys[i]!]!]);
    }
  }
  return [...seen.values()];
})();

export const TABLE_DESTINATIONS = DESTINATIONS.map(([key, km, via]) => ({ key, km, via: via.split(" ").filter(Boolean) }));
