export const layers = [
  [
    0,
    "Troposphere",
    "Weather forms here. Almost all atmospheric water vapor lives in this layer.",
  ],
  [
    12,
    "Stratosphere",
    "Above most clouds, ozone absorbs ultraviolet light and warms the air.",
  ],
  [
    50,
    "Mesosphere",
    "Most incoming meteors burn up here. Temperatures near the top can fall below −90°C.",
  ],
  [
    85,
    "Thermosphere",
    "Auroras glow here as charged particles collide with the upper atmosphere.",
  ],
  [
    100,
    "Edge of space",
    "The Kármán line marks a conventional boundary of space, 100 km above sea level.",
  ],
  [
    160,
    "Low Earth orbit",
    "At orbital altitudes the air is incredibly thin. Staying in orbit also requires sideways speed.",
  ],
  [
    400,
    "Station altitude",
    "The International Space Station typically circles Earth near this altitude.",
  ],
  [
    700,
    "Exosphere",
    "Hydrogen and helium are scattered through this outer layer. Satellites pass through traces of gas.",
  ],
  [2000, "Medium Earth orbit", "Between 2,000 and 35,786 km, satellites see more of Earth per orbit. GPS uses this band to cover the globe with fewer satellites than a low orbit would need."],
  [35786, "Geostationary altitude", "A circular equatorial orbit here can keep a satellite above one longitude."],
  [36000, "Cislunar space", "Beyond the geostationary belt, the Moon is still hundreds of thousands of kilometers away."],
  [384400, "Lunar flyby", "The Moon’s average orbital distance is 384,400 km from Earth’s center."],
  [406771, "Beyond lunar distance", "In April 2026, the Artemis II crew reached about 406,771 km from Earth, the farthest humans have traveled."],
  [150e6, "Solar flyby", "The Sun’s corona streams outward into the solar wind."],
  [1.65e9, "Saturn flyby", "Particles of ice and rock form the bright rings."],
  [4.8e9, "Kuiper Belt", "Icy bodies orbit beyond Neptune."],
  [18.5e9, "Heliopause", "The Sun’s wind gives way to interstellar plasma."],
  [300e9, "Oort Cloud", "A distant reservoir of icy bodies surrounds the Sun."],
  [15e12, "Solar system exit", "Beyond the outer Oort Cloud, the Milky Way stretches ahead."],
];
export function layerAt(km) {
  return layers.filter(([height]) => height <= km).at(-1);
}

export const flightMilestones = [
  ...layers,
  [10000,"Outer exosphere","Around this height, Earth’s outermost atmospheric layer gradually merges into space."],
  [20200,"GPS satellites","GPS navigation satellites orbit roughly 20,200 km above Earth and circle the planet about twice a day."],
  [1.5e6,"Webb’s distance","The Webb telescope orbits the Sun–Earth L2 point, roughly 1.5 million km from Earth."],
  [25.9e9,"One light-day","A radio signal takes about 24 hours to cross this distance, even at the speed of light."],
  [1, "Cloud base", "Low clouds form as rising air cools."],
  [6, "Middle troposphere", "The air usually cools as you climb, by about 6.5°C per kilometer."],
  [10, "Cruising altitude", "Passenger jets cruise near this height."],
  [20, "Stratospheric aerosols", "A thin layer of airborne particles scatters sunlight here."],
  [82, "Night-shining clouds", "Tiny ice crystals at the top of the mesosphere catch sunlight after sunset."],
  [26, "Weather balloons", "Balloon instruments measure winds above the jets."],
].sort(([a], [b]) => a - b);
