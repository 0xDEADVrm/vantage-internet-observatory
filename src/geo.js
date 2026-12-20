// Country weights (relative Internet traffic share, synthetic) and city sites for edge locations.
export const COUNTRY_WEIGHTS = {
  'United States of America': 100, China: 38, India: 62, Brazil: 30, Japan: 28, Germany: 34,
  'United Kingdom': 30, France: 26, Russia: 24, Indonesia: 27, Mexico: 18, Canada: 17,
  'South Korea': 15, Italy: 16, Spain: 15, Turkey: 14, Australia: 13, Vietnam: 13,
  Philippines: 12, Netherlands: 14, Poland: 11, Argentina: 10, Thailand: 11, Egypt: 9,
  Nigeria: 9, Pakistan: 9, Bangladesh: 8, Iran: 8, 'Saudi Arabia': 9, Colombia: 8,
  'South Africa': 7, Ukraine: 7, Malaysia: 8, Sweden: 6, Chile: 6, Peru: 5, Kenya: 4,
  Romania: 5, Belgium: 5, Switzerland: 5, Austria: 4, Israel: 4, 'United Arab Emirates': 5,
  Portugal: 4, Czechia: 4, Greece: 3, Hungary: 3, Norway: 3, Denmark: 3, Finland: 3,
  Ireland: 3, 'New Zealand': 2, Morocco: 3, Algeria: 3, Kazakhstan: 3, Iraq: 3, Ethiopia: 2,
  Venezuela: 2, Ecuador: 2, Taiwan: 9, Singapore: 6
};

// Edge sites: [name, lon, lat]
export const SITES = [
  ['Ashburn',-77.49,39.04],['New York',-74.0,40.71],['Chicago',-87.63,41.88],['Dallas',-96.8,32.78],
  ['Los Angeles',-118.24,34.05],['San Jose',-121.89,37.34],['Seattle',-122.33,47.61],['Miami',-80.19,25.76],
  ['Atlanta',-84.39,33.75],['Denver',-104.99,39.74],['Toronto',-79.38,43.65],['Montréal',-73.57,45.5],
  ['Vancouver',-123.12,49.28],['Mexico City',-99.13,19.43],['Bogotá',-74.07,4.71],['Lima',-77.04,-12.05],
  ['Santiago',-70.67,-33.45],['Buenos Aires',-58.38,-34.6],['São Paulo',-46.63,-23.55],['Rio de Janeiro',-43.17,-22.91],
  ['Fortaleza',-38.54,-3.73],['Quito',-78.47,-0.18],['Panama City',-79.52,8.98],['London',-0.13,51.51],
  ['Manchester',-2.24,53.48],['Dublin',-6.26,53.35],['Paris',2.35,48.86],['Marseille',5.37,43.3],
  ['Amsterdam',4.9,52.37],['Brussels',4.35,50.85],['Frankfurt',8.68,50.11],['Berlin',13.4,52.52],
  ['Munich',11.58,48.14],['Zürich',8.54,47.38],['Milan',9.19,45.46],['Rome',12.5,41.9],
  ['Madrid',-3.7,40.42],['Barcelona',2.17,41.39],['Lisbon',-9.14,38.72],['Vienna',16.37,48.21],
  ['Prague',14.42,50.08],['Warsaw',21.01,52.23],['Stockholm',18.07,59.33],['Oslo',10.75,59.91],
  ['Copenhagen',12.57,55.68],['Helsinki',24.94,60.17],['Bucharest',26.1,44.43],['Sofia',23.32,42.7],
  ['Athens',23.73,37.98],['Istanbul',28.98,41.01],['Kyiv',30.52,50.45],['Moscow',37.62,55.76],
  ['Tel Aviv',34.78,32.09],['Dubai',55.27,25.2],['Riyadh',46.68,24.71],['Doha',51.53,25.29],
  ['Cairo',31.24,30.04],['Casablanca',-7.59,33.57],['Lagos',3.38,6.52],['Accra',-0.19,5.6],
  ['Nairobi',36.82,-1.29],['Addis Ababa',38.75,9.03],['Johannesburg',28.05,-26.2],['Cape Town',18.42,-33.92],
  ['Dar es Salaam',39.28,-6.79],['Kigali',30.06,-1.95],['Mumbai',72.88,19.08],['New Delhi',77.21,28.61],
  ['Chennai',80.27,13.08],['Bengaluru',77.59,12.97],['Hyderabad',78.49,17.39],['Kolkata',88.36,22.57],
  ['Karachi',67.0,24.86],['Dhaka',90.41,23.81],['Colombo',79.86,6.93],['Kathmandu',85.32,27.72],
  ['Singapore',103.82,1.35],['Kuala Lumpur',101.69,3.14],['Jakarta',106.85,-6.21],['Bangkok',100.5,13.76],
  ['Ho Chi Minh City',106.63,10.82],['Hanoi',105.85,21.03],['Manila',120.98,14.6],['Hong Kong',114.17,22.32],
  ['Taipei',121.57,25.03],['Seoul',126.98,37.57],['Tokyo',139.69,35.69],['Osaka',135.5,34.69],
  ['Shanghai',121.47,31.23],['Beijing',116.4,39.9],['Guangzhou',113.26,23.13],['Sydney',151.21,-33.87],
  ['Melbourne',144.96,-37.81],['Perth',115.86,-31.95],['Brisbane',153.03,-27.47],['Auckland',174.76,-36.85],
  ['Almaty',76.95,43.24],['Tashkent',69.24,41.3],['Baku',49.87,40.41],['Tbilisi',44.79,41.72],
  ['Anchorage',-149.9,61.22],['Honolulu',-157.86,21.31],['Reykjavík',-21.94,64.15],['Guam',144.79,13.44]
];

// Representative coordinates used for outage pins & attack arcs.
export const CAPITALS = {
  'United States of America':[-98,39],China:[104,35],India:[78,22],Brazil:[-51,-10],Japan:[138,36],
  Germany:[10,51],'United Kingdom':[-2,54],France:[2,46],Russia:[60,58],Indonesia:[113,-2],
  Mexico:[-102,23],Canada:[-100,56],'South Korea':[128,36],Italy:[12.5,42.5],Spain:[-4,40],
  Turkey:[35,39],Australia:[134,-25],Vietnam:[106,16],Philippines:[122,12],Netherlands:[5.3,52.1],
  Poland:[19,52],Argentina:[-64,-34],Thailand:[101,15],Egypt:[30,27],Nigeria:[8,9.5],Pakistan:[70,30],
  Bangladesh:[90,24],Iran:[53,32],'Saudi Arabia':[45,24],Colombia:[-74,4],'South Africa':[24,-29],
  Ukraine:[31,49],Malaysia:[102,4],Sweden:[16,62],Chile:[-71,-33],Peru:[-75,-10],Kenya:[38,0.5],
  Iraq:[44,33],Ethiopia:[39,8.5],Venezuela:[-66,7],Taiwan:[121,23.7],Singapore:[103.8,1.35],
  Syria:[38,35],Sudan:[30,15],Libya:[17,27],Afghanistan:[66,34],Myanmar:[96,21],Cuba:[-79,22],
  Haiti:[-72.3,19],Yemen:[48,15.5],Somalia:[46,6],'Dem. Rep. Congo':[23,-3],Tanzania:[35,-6],
  Senegal:[-14.5,14.5],Mozambique:[35,-18],Algeria:[3,28],Morocco:[-6,32],Kazakhstan:[67,48]
};
