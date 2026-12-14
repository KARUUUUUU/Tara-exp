// Seed data. Everything on the Boracay Trip, Hotel in Malay, the five explore
// places and James's profile comes straight from the Figma file. Details the
// design never showed (prices/highlights of the other four events, place
// descriptions) are placeholder copy in the same voice.

export type User = {
  id: string
  name: string
  handle: string
  avatar: string
  tagline?: string
  verified?: boolean
  bio?: string[]
  travelBuddies?: number
  followers?: number
  experiences?: string[]
}

/** A point on the real map (WGS84 degrees). */
export type LatLng = { lat: number; lng: number }

export type Highlight = { icon: IconName; title: string; text: string }
export type Amenity = { icon: IconName; label: string }

export type TaraEvent = {
  id: string
  title: string
  location: string
  region: string
  start: string // ISO date
  end: string
  price: number
  views: number
  postedDaysAgo: number
  hostId: string
  images: string[]
  description: string
  highlights: Highlight[]
  inclusions: Amenity[]
  joinerIds: string[]
  interestedIds: string[]
  interestedExtra: number
  maxGroup: number | null
  placeId?: string
  /** where the trip happens, pinned on the map */
  coords?: LatLng
}

export type Place = {
  id: string
  name: string
  subtitle: string
  address: string
  priceMin: number
  priceMax: number
  perPax: number
  rating: number
  hours: string
  images: string[]
  description: string
  amenities: Amenity[]
  /** pin position on the 1386×918 map image, in image pixels */
  pin: { x: number; y: number }
  coords: LatLng
}

export type IconName =
  | 'umbrella' | 'palm' | 'mic' | 'bag' | 'ac' | 'bread' | 'wifi' | 'moon' | 'cocktail'
  | 'bed' | 'bell' | 'parking' | 'desk' | 'coffee' | 'music' | 'camera' | 'boat' | 'sun' | 'waves' | 'check'

const img = (p: string) => `/img/${p}`
const range = (prefix: string, n: number) => Array.from({ length: n }, (_, i) => img(`${prefix}-${i + 1}.jpg`))
// Same order as the Figma "Automatic Slider": beach-loungers shot first.
const boracay = [3, 2, 5, 1, 4].map((n) => img(`events/boracay-${n}.jpg`))

export const users: Record<string, User> = {
  luna: { id: 'luna', name: 'Luna Lopez', handle: 'luna.lopez', avatar: img('avatars/luna.jpg'), tagline: 'Fun Traveler', verified: true },
  andrew: { id: 'andrew', name: 'Andrew Thompson', handle: 'drew_thompson', avatar: img('avatars/andrew.jpg'), tagline: 'Hill Chaser', verified: true },
  natalie: { id: 'natalie', name: 'Natalie Perez', handle: 'nat.perez', avatar: img('avatars/natalie.jpg'), tagline: 'Cave Explorer', verified: true },
  ariana: { id: 'ariana', name: 'Ariana Kelly', handle: 'ariana.k', avatar: img('avatars/ariana.jpg'), tagline: 'Island Hopper', verified: true },
  lydia: { id: 'lydia', name: 'Lydia Hernandez', handle: 'lydiah', avatar: img('avatars/lydia.jpg'), tagline: 'Waterfall Lover', verified: true },
  james: {
    id: 'james', name: 'James Paulo Lantino', handle: 'James_Lantino', avatar: img('profile/james.jpg'),
    bio: ['😝 21 model', '💸 Bussiness minded', '🍹 Time is short travel more'],
    travelBuddies: 12, followers: 1000, experiences: range('profile/exp', 6),
  },
  doug: { id: 'doug', name: 'Doug', handle: 'doug', avatar: img('avatars/doug.jpg') },
  sherman: { id: 'sherman', name: 'Sherman', handle: 'sherman', avatar: img('avatars/sherman.jpg') },
  anastasia: { id: 'anastasia', name: 'Anastasia', handle: 'anastasia', avatar: img('avatars/anastasia.jpg') },
  kathryn: { id: 'kathryn', name: 'Kathryn', handle: 'kathryn', avatar: img('avatars/kathryn.jpg') },
  tyrone: { id: 'tyrone', name: 'Tyrone', handle: 'tyrone', avatar: img('avatars/tyrone.jpg') },
  meredith: { id: 'meredith', name: 'Meredith', handle: 'meredith', avatar: img('avatars/meredith.jpg') },
  alan: { id: 'alan', name: 'Alan', handle: 'alan', avatar: img('avatars/alan.jpg') },
  joyce: { id: 'joyce', name: 'Joyce', handle: 'joyce', avatar: img('avatars/joyce.jpg') },
  lillie: { id: 'lillie', name: 'Lillie', handle: 'lillie', avatar: img('avatars/lillie.jpg') },
  meghan: { id: 'meghan', name: 'Meghan', handle: 'meghan', avatar: img('avatars/meghan.jpg') },
  teresa: { id: 'teresa', name: 'Teresa', handle: 'teresa', avatar: img('avatars/teresa.jpg') },
  sheila: { id: 'sheila', name: 'Sheila', handle: 'sheila', avatar: img('avatars/sheila.jpg') },
  sophie: { id: 'sophie', name: 'Sophie', handle: 'sophie', avatar: img('avatars/sophie.jpg') },
}

const commonInclusions: Amenity[] = [
  { icon: 'umbrella', label: 'Beachfront Access' },
  { icon: 'palm', label: 'Scenic Ocean Views' },
  { icon: 'mic', label: 'Evening Entertainment' },
  { icon: 'bag', label: 'Local Market Tour' },
  { icon: 'ac', label: 'Air-conditioned Rooms' },
  { icon: 'bread', label: 'Daily Breakfast' },
  { icon: 'wifi', label: 'Free Wi-Fi' },
]

const joiners = ['doug', 'sherman', 'anastasia', 'kathryn', 'tyrone', 'meredith']
const interested = ['alan', 'joyce', 'lillie', 'meghan', 'teresa', 'sheila', 'sophie']

export const seedEvents: TaraEvent[] = [
  {
    id: 'boracay-trip', coords: { lat: 11.958, lng: 121.925 }, title: 'Boracay Trip', location: 'White Beach, Boracay', region: 'Aklan',
    start: '2027-07-13', end: '2027-07-15', price: 13500, views: 580, postedDaysAgo: 1, hostId: 'luna',
    images: boracay, placeId: 'hotel-malay', maxGroup: 12,
    description: 'Escape to Paradise! Join us for an unforgettable adventure in Boracay. Experience the crystal-clear waters, stunning sunsets, and vibrant nightlife. Book your spot now and make memories that will last a lifetime!\n\n#BoracayTrip #BeachGetaway #ParadiseFound',
    highlights: [
      { icon: 'umbrella', title: 'Unwind on Pristine Shores', text: 'Soak up the sun, lounge in a hammock, or take a refreshing dip in the turquoise waters.' },
      { icon: 'moon', title: 'Nightlife Under the Stars', text: "Experience Boracay's famous nightlife at a beach bar with live music and fire dancers." },
      { icon: 'cocktail', title: 'Taste of Boracay', text: 'Immerse yourself in the local food scene with a guided walking tour and food tasting. Sample fresh seafood, traditional island dishes, and tropical fruits.' },
    ],
    inclusions: commonInclusions, joinerIds: joiners, interestedIds: interested, interestedExtra: 25,
  },
  {
    id: 'chocolate-hills', coords: { lat: 9.8297, lng: 124.1397 }, title: 'Chocolately Adventure', location: 'Chocolate Hills, Bohol', region: 'Bohol',
    start: '2027-07-19', end: '2027-07-21', price: 8500, views: 265, postedDaysAgo: 4, hostId: 'andrew',
    images: range('events/chocolate', 4), maxGroup: 8,
    description: 'Three days around the Chocolate Hills: sunrise at the viewing deck, ATV rides through the hills, a Loboc river cruise and a stop to meet the tarsiers.\n\n#Bohol #ChocolateHills',
    highlights: [
      { icon: 'sun', title: 'Sunrise Over the Hills', text: 'Catch first light from the viewing deck as the hills turn from green to gold.' },
      { icon: 'boat', title: 'Loboc River Cruise', text: 'Floating lunch buffet down the river with live acoustic music.' },
      { icon: 'camera', title: 'Tarsier Sanctuary', text: 'A quiet guided walk to see the tiny tarsiers in their natural habitat.' },
    ],
    inclusions: commonInclusions.slice(3), joinerIds: ['tyrone', 'kathryn', 'doug'], interestedIds: ['joyce', 'sophie'], interestedExtra: 8,
  },
  {
    id: 'underground-river', coords: { lat: 10.1925, lng: 118.9264 }, title: 'Underground River Cave Tour', location: 'Puerto Princesa, Palawan', region: 'Palawan',
    start: '2027-07-20', end: '2027-07-21', price: 6800, views: 892, postedDaysAgo: 5, hostId: 'natalie',
    images: range('events/puerto', 5), maxGroup: 10,
    description: 'Paddle into one of the New 7 Wonders of Nature. We will boat through the Puerto Princesa Subterranean River, then spend the afternoon on Honda Bay.\n\n#Palawan #UndergroundRiver',
    highlights: [
      { icon: 'boat', title: 'Into the Cave', text: 'A guided paddle boat ride through the limestone caverns of the underground river.' },
      { icon: 'waves', title: 'Honda Bay Hopping', text: 'Snorkel and picnic across three sandbar islands.' },
      { icon: 'cocktail', title: 'Kalui Dinner', text: 'A seafood feast at one of Puerto Princesa’s most loved restaurants.' },
    ],
    inclusions: commonInclusions.slice(2), joinerIds: ['anastasia', 'meredith', 'sherman', 'doug'], interestedIds: ['alan', 'teresa', 'lillie'], interestedExtra: 14,
  },
  {
    id: 'siargao-hopping', coords: { lat: 9.7836, lng: 126.1592 }, title: 'Siargao Island Hopping', location: 'Siargao, Surigao del Norte', region: 'Surigao del Norte',
    start: '2027-07-28', end: '2027-07-31', price: 11200, views: 485, postedDaysAgo: 7, hostId: 'ariana',
    images: range('events/siargao', 5), maxGroup: 6,
    description: 'Naked Island, Daku and Guyam in a day, a surf lesson at Cloud 9 and slow evenings in General Luna.\n\n#Siargao #IslandLife',
    highlights: [
      { icon: 'boat', title: 'Three-Island Hop', text: 'Naked, Daku and Guyam islands with a grilled seafood lunch on the beach.' },
      { icon: 'waves', title: 'Surf at Cloud 9', text: 'A beginner surf lesson with a local instructor.' },
      { icon: 'palm', title: 'Coconut Road', text: 'Motorbike ride along the famous palm-lined road at golden hour.' },
    ],
    inclusions: commonInclusions, joinerIds: ['james', 'kathryn', 'tyrone'], interestedIds: ['meghan', 'sheila'], interestedExtra: 6,
  },
  {
    id: 'kawasan-falls', coords: { lat: 9.8048, lng: 123.3744 }, title: 'Kawasan Falls Swimming', location: 'Kawasan Falls, Cebu', region: 'Cebu',
    start: '2027-07-18', end: '2027-07-21', price: 4500, views: 795, postedDaysAgo: 7, hostId: 'lydia',
    images: range('events/kawasan', 5), maxGroup: null,
    description: 'Canyoneering down to the turquoise pools of Kawasan Falls, then sardine-run snorkeling in Moalboal.\n\n#Cebu #KawasanFalls',
    highlights: [
      { icon: 'waves', title: 'Canyoneering', text: 'Jump, slide and swim your way down the Badian canyon.' },
      { icon: 'umbrella', title: 'Moalboal Sardine Run', text: 'Snorkel with millions of sardines just off the shore.' },
      { icon: 'cocktail', title: 'Lechon Lunch', text: 'Cebu’s famous lechon, straight from the spit.' },
    ],
    inclusions: commonInclusions.slice(1, 6), joinerIds: ['sherman', 'meredith'], interestedIds: interested.slice(0, 4), interestedExtra: 12,
  },
]

export const places: Place[] = [
  {
    id: 'hotel-malay', name: 'Hotel in Malay', subtitle: 'Hotel room in Siesta Spaces, Boracay', address: 'Siesta Spaces, Boracay',
    priceMin: 2500, priceMax: 3000, perPax: 3000, rating: 5.0, hours: 'Day and Night', images: boracay,
    description: 'Experience a comfortable and relaxing stay at Hotel in Malay. Our hotel boasts a strategic location, placing you close to all the exciting attractions of bars and white beaches.',
    amenities: [
      { icon: 'bed', label: 'Comfortable Rooms' }, { icon: 'bell', label: 'Room Service' }, { icon: 'parking', label: 'Free Parking' },
      { icon: 'desk', label: '24/7 Front Desk Service' }, { icon: 'ac', label: 'Air-conditioned Rooms' }, { icon: 'wifi', label: 'Free Wi-Fi' },
      { icon: 'coffee', label: 'Daily Continental Breakfast' },
    ],
    pin: { x: 352, y: 200 }, coords: { lat: 11.9631, lng: 121.925 },
  },
  {
    id: 'prisma', name: 'Prisma', subtitle: 'Cocktail bar in Station 2, Boracay', address: 'Station 2, Main Road Boracay',
    priceMin: 1500, priceMax: 3000, perPax: 1500, rating: 4.6, hours: 'Day and Night', images: range('places/prisma', 5),
    description: 'A neon-lit cocktail bar on the main road with signature tropical drinks, a lush garden wall and a bar crew that knows how to start the night.',
    amenities: [
      { icon: 'cocktail', label: 'Signature Cocktails' }, { icon: 'music', label: 'Live DJ on Weekends' },
      { icon: 'ac', label: 'Air-conditioned Lounge' }, { icon: 'wifi', label: 'Free Wi-Fi' },
    ],
    pin: { x: 306, y: 408 }, coords: { lat: 11.9585, lng: 121.9268 },
  },
  {
    id: 'secret-beach', name: 'Secret Beach', subtitle: 'Hidden cove in Malay, Aklan', address: 'Malay, Aklan',
    priceMin: 500, priceMax: 1500, perPax: 500, rating: 4.0, hours: 'Day and Night', images: range('places/secret', 5),
    description: 'A quiet cove tucked behind the rocks, reachable on foot at low tide. Clear water, rock arches and almost nobody around.',
    amenities: [{ icon: 'waves', label: 'Snorkeling Spot' }, { icon: 'camera', label: 'Photo Spots' }, { icon: 'sun', label: 'Sunset Views' }],
    pin: { x: 1127, y: 431 }, coords: { lat: 11.979, lng: 121.9137 },
  },
  {
    id: 'cagban-beach', name: 'Cagban Beach', subtitle: 'Beach by the jetty port, Malay, Aklan', address: 'Malay, Aklan',
    priceMin: 500, priceMax: 1500, perPax: 500, rating: 4.2, hours: 'Day and Night', images: range('places/cagban', 5),
    description: 'The first beach you see when you arrive. Calm water, outrigger boats and some of the best sunsets on the island.',
    amenities: [{ icon: 'boat', label: 'Boat Rentals' }, { icon: 'sun', label: 'Sunset Views' }, { icon: 'umbrella', label: 'Beach Loungers' }],
    pin: { x: 490, y: 871 }, coords: { lat: 11.9441, lng: 121.933 },
  },
  {
    id: 'tambisaan-beach', name: 'Tambisaan Beach', subtitle: 'Snorkeling beach on Jetty Port Rd', address: 'Jetty Port Rd, Aklan',
    priceMin: 1000, priceMax: 1300, perPax: 1000, rating: 4.3, hours: 'Day and Night', images: range('places/tambisaan', 4),
    description: 'A laid-back beach on the east side known for its coral garden. Bring a mask: the reef starts a few metres from shore.',
    amenities: [{ icon: 'waves', label: 'Coral Garden' }, { icon: 'boat', label: 'Kayak Rentals' }, { icon: 'palm', label: 'Shaded Huts' }],
    pin: { x: 402, y: 779 }, coords: { lat: 11.9487, lng: 121.9391 },
  },
]

export const MAP = { src: img('map/boracay.png'), width: 1386, height: 918, startX: 513, startY: 193 }

export const peso = (n: number) => '₱' + n.toLocaleString('en-PH')

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
export const monthName = (m: number) => MONTHS[m]
export function dateRange(start: string, end: string) {
  const s = new Date(start + 'T00:00'), e = new Date(end + 'T00:00')
  const sm = MONTHS[s.getMonth()]
  if (s.getMonth() === e.getMonth()) return `${sm} ${s.getDate()} – ${e.getDate()}`
  return `${sm} ${s.getDate()} – ${MONTHS[e.getMonth()]} ${e.getDate()}`
}
export function postedAgo(days: number) {
  if (days <= 0) return 'Posted Today'
  if (days === 1) return 'Posted 1 Day Ago'
  if (days < 7) return `Posted ${days} Days Ago`
  const w = Math.floor(days / 7)
  return `Posted ${w} Week${w > 1 ? 's' : ''} Ago`
}
