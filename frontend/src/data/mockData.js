import silverHyundaiTucsonPhoto from '../../Assets/Silver Hyundai Tucson entry photo (2).png'

const standardLevels = [
  {
    level: 'Level 1',
    code: 'L1',
    zones: [
      { name: 'Zone A', code: 'A', total: 12, available: 6, labels: ['A01', 'A02', 'A03', 'A04', 'A05', 'A06', 'B01', 'B02', 'B03', 'B04', 'B05', 'B06'] },
      { name: 'Zone B', code: 'B', total: 12, available: 5 },
      { name: 'Zone C', code: 'C', total: 12, available: 4 },
    ],
  },
  {
    level: 'Level 2',
    code: 'L2',
    zones: [
      { name: 'Zone A', code: 'A', total: 12, available: 5 },
      { name: 'Zone B', code: 'B', total: 12, available: 4 },
      { name: 'Zone C', code: 'C', total: 10, available: 4 },
      { name: 'Zone D', code: 'D', total: 10, available: 4 },
    ],
  },
  {
    level: 'Level 3',
    code: 'L3',
    zones: [
      { name: 'Zone A', code: 'A', total: 10, available: 4 },
      { name: 'Zone B', code: 'B', total: 10, available: 3 },
      { name: 'Zone C', code: 'C', total: 10, available: 3 },
      { name: 'Zone D', code: 'D', total: 10, available: 3 },
    ],
  },
]

export const locations = [
  {
    id: 'harbor',
    name: 'Harbor Center',
    city: 'San Francisco, CA',
    address: '425 Embarcadero, San Francisco',
    type: 'Commercial garage',
    levels: standardLevels,
  },
  {
    id: 'juniper',
    name: 'Juniper Hotel',
    city: 'San Francisco, CA',
    address: '850 Mason Street, San Francisco',
    type: 'Hotel parking',
    levels: standardLevels,
  },
  {
    id: 'westline',
    name: 'Westline Medical',
    city: 'Oakland, CA',
    address: '3100 Broadway, Oakland',
    type: 'Hospital parking',
    levels: [
      { level: 'Level 1', code: 'L1', zones: [{ name: 'Zone A', code: 'A', total: 20, available: 10 }, { name: 'Zone B', code: 'B', total: 20, available: 9 }, { name: 'Zone C', code: 'C', total: 20, available: 7 }] },
      { level: 'Level 2', code: 'L2', zones: [{ name: 'Zone A', code: 'A', total: 20, available: 9 }, { name: 'Zone B', code: 'B', total: 20, available: 9 }, { name: 'Zone C', code: 'C', total: 20, available: 8 }] },
      { level: 'Level 3', code: 'L3', zones: [{ name: 'Zone A', code: 'A', total: 20, available: 9 }, { name: 'Zone B', code: 'B', total: 20, available: 9 }, { name: 'Zone C', code: 'C', total: 20, available: 8 }] },
    ],
  },
]

export const vehicleCatalog = [
  { type: 'SUV', makeModel: 'Toyota RAV4', color: 'Gray' },
  { type: 'Sedan', makeModel: 'Honda Civic', color: 'White' },
  { type: 'Sedan', makeModel: 'Tesla Model 3', color: 'White' },
  { type: 'SUV', makeModel: 'BMW X3', color: 'Black' },
  { type: 'Van', makeModel: 'Ford Transit', color: 'Silver' },
  { type: 'SUV', makeModel: 'Kia Sportage', color: 'Black' },
  { type: 'Wagon', makeModel: 'Subaru Outback', color: 'Blue' },
  { type: 'SUV', makeModel: 'Audi Q5', color: 'Gray' },
]

export const sampleVehiclesBySlot = {
  'harbor-L1-A-A01': { plate: '8JRV 582', type: 'SUV', makeModel: 'BMW X3', color: 'Black', ticket: 1041, minutesAgo: 61 },
  'harbor-L1-A-A02': { plate: '8LKM 214', type: 'SUV', makeModel: 'Toyota RAV4', color: 'Gray', ticket: 1048, minutesAgo: 4 },
  'harbor-L1-A-A05': { plate: '9CFD 301', type: 'Sedan', makeModel: 'Honda Civic', color: 'White', ticket: 1047, minutesAgo: 17 },
  'harbor-L1-A-B01': { plate: '7VKR 608', type: 'Sedan', makeModel: 'Tesla Model 3', color: 'White', ticket: 1042, minutesAgo: 52 },
  'harbor-L1-A-B03': { plate: '6HLS 744', type: 'Van', makeModel: 'Ford Transit', color: 'Silver', ticket: 1038, minutesAgo: 83 },
  'harbor-L1-A-B05': { plate: '5MPR 216', type: 'SUV', makeModel: 'Kia Sportage', color: 'Black', ticket: 1035, minutesAgo: 104 },
  'harbor-L1-B-B06': {
    plate: '6JTR 458',
    type: 'Passenger car',
    makeModel: 'Hyundai Tucson',
    color: 'Silver',
    ticket: 1029,
    minutesAgo: 135,
    vehiclePhoto: silverHyundaiTucsonPhoto,
  },
}

export const teamMembers = [
  { id: 'owner', name: 'Taylor Brooks', email: 'owner@parkflow.demo', role: 'Owner', status: 'Active' },
  { id: 'manager', name: 'Priya Shah', email: 'manager@parkflow.demo', role: 'Manager', status: 'Active' },
  { id: 'attendant', name: 'Alex Morgan', email: 'attendant@parkflow.demo', role: 'Attendant', status: 'Active' },
  { id: 'cashier', name: 'Jordan Lee', email: 'cashier@parkflow.demo', role: 'Cashier', status: 'Active' },
]
