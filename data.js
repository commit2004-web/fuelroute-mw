const stations = {
  N1:  { name: "NOCMA Blantyre Depot", road: "M1 Road (Matindi / Lunzu)", lat: -15.835, lng: 35.015 },
  N2:  { name: "Mount Meru Filling Station", road: "M1 Road (Lunzu)", lat: -15.825, lng: 35.025 },
  N3:  { name: "Petroda Filling Station Kameza", road: "M1 / Kameza Roundabout", lat: -15.795, lng: 35.045 },
  N4:  { name: "Puma Energy Kameza", road: "Zalewa Road (M1 / Kameza)", lat: -15.788, lng: 35.058 },
  N5:  { name: "Puma Energy Malawi Chileka Service Station", road: "Chileka Road (S137)", lat: -15.695, lng: 34.985 },
  N6:  { name: "Puma Energy Nyambadwe", road: "Chileka Road (Nyambadwe)", lat: -15.775, lng: 35.035 },
  N7:  { name: "Mt Meru Nyambadwe Filling Station", road: "Chileka Road (Nyambadwe)", lat: -15.770, lng: 35.042 },
  N8:  { name: "TotalEnergies Nyambadwe Service Station", road: "Chileka Road (Makata Link)", lat: -15.762, lng: 35.050 },
  N9:  { name: "Puma Energy Namiwawa", road: "Glyn Jones Road (Namiwawa)", lat: -15.778, lng: 35.065 },
  N10: { name: "Puma Kabula Filling Station", road: "Glyn Jones Road (Blantyre CBD)", lat: -15.788, lng: 35.062 },
  N11: { name: "Petroda Clock Tower Filling Station", road: "Victoria Avenue / Clock Tower (CBD)", lat: -15.795, lng: 35.058 },
  N12: { name: "TotalEnergies Sam Singh Service Station", road: "Hanover Avenue (Blantyre CBD)", lat: -15.802, lng: 35.048 },
  N13: { name: "Mount Pleasant Petroda Filling Station", road: "Mahatma Gandhi Road", lat: -15.808, lng: 35.038 },
  N14: { name: "TotalEnergies Mount Pleasant Service Station", road: "Mahatma Gandhi Road (Crossroads)", lat: -15.815, lng: 35.030 },
  N15: { name: "Puma Energy Malawi Soche Service Station", road: "Kenyatta Drive (Soche)", lat: -15.825, lng: 35.022 },
  N16: { name: "TotalEnergies Chichiri Service Station", road: "Masauko Chipembere Hwy / Livingstone Ave", lat: -15.798, lng: 35.030 },
  N17: { name: "TotalEnergies Limbe Dalton Service Station", road: "Kenyatta Drive / Dalton Road (Limbe)", lat: -15.812, lng: 35.052 },
  N18: { name: "Mt Meru Filling Station (Limbe Market)", road: "Churchill Road / Limbe Market", lat: -15.818, lng: 35.058 },
  N19: { name: "Petroda Munif Station", road: "Livingstone Avenue (Illovo / Limbe)", lat: -15.828, lng: 35.065 },
  N20: { name: "Puma Energy Makhetha", road: "Nkolokoti Parkway (Makhetha)", lat: -15.788, lng: 35.028 }
};

const edges = [
  ["N1", "N2", 5.8], ["N2", "N3", 7.4], ["N3", "N4", 0.4], ["N3", "N20", 8.5],
  ["N4", "N5", 9.2], ["N4", "N6", 2.5], ["N6", "N7", 0.6], ["N7", "N8", 0.8],
  ["N8", "N9", 2.1], ["N8", "N10", 2.4], ["N8", "N16", 4.6], ["N9", "N10", 1.2],
  ["N10", "N11", 0.6], ["N10", "N12", 0.7], ["N11", "N12", 0.5], ["N11", "N13", 2.3],
  ["N11", "N16", 3.9], ["N12", "N16", 3.8], ["N13", "N14", 0.7], ["N13", "N15", 2.8],
  ["N14", "N15", 2.2], ["N14", "N16", 2.6], ["N15", "N16", 3.1], ["N15", "N17", 4.5],
  ["N16", "N17", 2.8], ["N16", "N20", 4.1], ["N17", "N18", 0.4], ["N17", "N19", 1.6],
  ["N18", "N19", 1.5], ["N18", "N20", 3.2]
];

const graphSpeeds = { highway: 60, arterial: 40, urban: 25 };

function travelMinutes(distance) {
  const speed = distance >= 7 ? graphSpeeds.highway : distance >= 3.5 ? graphSpeeds.arterial : graphSpeeds.urban;
  return distance / speed * 60;
}

const roads = edges.map(([from, to, km]) => ({
  from,
  to,
  km,
  min: travelMinutes(km),
  key: [from, to].sort().join("|")
}));
