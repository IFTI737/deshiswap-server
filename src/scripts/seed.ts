/**
 * Fills an empty database with categories, three demo accounts and demo listings.
 * Safe to run again: it only adds what is missing.
 *
 *   npm run seed
 */

import mongoose, { Types } from 'mongoose';
import { connectDB, disconnectDB } from '../config/db';
import env from '../config/env';
import { SellerStatus, UserRole } from '../constants/roles';
import { Category } from '../modules/category/category.model';
import { Listing, ListingCondition } from '../modules/listing/listing.model';
import { User } from '../modules/user/user.model';

const photo = (id: string) => `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=1200&q=75`;

const CATEGORIES = [
  ['electronics', 'Electronics', 'Phones, laptops, cameras and other gadgets', '1511707171634-5f897ff02aa9'],
  ['furniture', 'Furniture', 'Sofas, chairs, tables and lamps for every room', '1555041469-a586c61ea9bc'],
  ['vehicles', 'Vehicles', 'Motorcycles, cars and bicycles', '1485965120184-e220f721d03e'],
  ['books', 'Books', 'Textbooks, novels and guides at student prices', '1512820790803-83ca734da794'],
  ['fashion', 'Fashion', 'Clothes, shoes and accessories with life left in them', '1445205170230-053b83016050'],
  ['home-appliances', 'Home Appliances', 'Fridges, washing machines and kitchen helpers', '1571175443880-49e1d25b2bc5'],
] as const;

type DemoListing = [
  category: string,
  title: string,
  price: number,
  condition: ListingCondition,
  location: string,
  photoId: string,
  isFeatured: boolean,
  description: string,
];

const LISTINGS: DemoListing[] = [
  ['electronics', 'iPhone X 64GB, battery replaced', 24500, 'used', 'Mirpur, Dhaka', '1511707171634-5f897ff02aa9', true, 'Used for three years with a case. The battery was replaced last year and holds a full day. There is a small scratch near the charging port. Box and cable included.'],
  ['electronics', 'iPhone 12 Pro 128GB Graphite', 58000, 'like-new', 'Dhanmondi, Dhaka', '1592750475338-74b7b21085ab', true, 'Bought in 2023 and hardly used as a second phone. No dents, no repairs. Face ID and all cameras work. Comes with the original box.'],
  ['electronics', 'Thin laptop for study and office', 42000, 'used', 'Uttara, Dhaka', '1496181133206-80ce9b88a853', false, '14 inch laptop with 8GB RAM and 256GB SSD. Good for browsing, Office and online classes. Around five hours of battery. Charger included.'],
  ['electronics', 'Sony camera with two lenses', 65000, 'used', 'Agrabad, Chattogram', '1516035069371-29a1b244cc32', true, 'Camera body with a kit lens and a 50mm lens. The shutter count is low because it was only used for family events. Bag and two batteries included.'],
  ['electronics', 'Wireless over-ear headphones', 3200, 'like-new', 'Banani, Dhaka', '1505740420928-5e560c06d30e', false, 'Clear sound and soft ear cushions. Used for a few weeks before I moved to earbuds. Charges by USB-C and lasts about 20 hours.'],
  ['electronics', 'PlayStation 5 with one controller', 52000, 'used', 'Bashundhara, Dhaka', '1606144042614-b2417e99c4e3', true, 'Works perfectly and stays quiet. Selling because exams are coming. One controller, HDMI and power cable included. You can test it before taking it.'],
  ['electronics', 'Smart TV 43 inch', 27500, 'refurbished', 'Khulna Sadar, Khulna', '1593359677879-a4bb92f829d1', false, 'Full HD smart TV. The backlight was repaired by a service centre and has a three month shop warranty left. Remote and wall mount included.'],
  ['furniture', 'Green velvet three seat sofa', 28000, 'used', 'Gulshan, Dhaka', '1555041469-a586c61ea9bc', true, 'Solid wooden legs and firm cushions. No tears and no pets at home. It needs two people to carry. Pick up from the second floor.'],
  ['furniture', 'Wooden stool, white', 950, 'used', 'Sylhet Sadar, Sylhet', '1503602642458-232111445657', false, 'Simple and strong stool. Good beside a kitchen counter or as a plant stand. A few paint marks on the seat.'],
  ['furniture', 'Work desk with chair', 11500, 'like-new', 'Mohammadpur, Dhaka', '1518455027359-f3f8164ba6bd', false, 'Wide desk with enough room for a monitor and books. The chair height can be adjusted. Used for one year of remote work. Computer not included.'],
  ['furniture', 'Dining table for four', 16500, 'used', 'Rajshahi Sadar, Rajshahi', '1577140917170-285929fb55b7', false, 'Solid wood table with four chairs. Light water marks on top that can be polished. Selling because we are moving to a smaller flat.'],
  ['furniture', 'Metal reading lamp', 1200, 'like-new', 'Lalmatia, Dhaka', '1507473885765-e6ed057f782c', false, 'Tall lamp with a head you can turn. Takes a normal LED bulb. Good for a study corner or beside the bed.'],
  ['vehicles', 'City bicycle, single speed', 13500, 'used', 'Halishahar, Chattogram', '1485965120184-e220f721d03e', true, 'Light steel frame with a leather seat. New brake pads and tyres last month. Good for daily rides to campus or the office.'],
  ['vehicles', 'Black road bike with 18 gears', 34000, 'like-new', 'Khilgaon, Dhaka', '1532298229144-0ec0c57515c7', false, 'Aluminium frame, size M. Ridden for less than 300 km. Gears were tuned at a shop. Lock and pump included.'],
  ['vehicles', 'Red sports motorcycle', 385000, 'used', 'Cumilla Sadar, Cumilla', '1568772585407-9361f9bf3a87', false, 'Papers are up to date and serviced on time. 14,000 km on the meter. Never had an accident. Serious buyers can take a test ride.'],
  ['books', 'Startup and business books, set of 7', 2400, 'used', 'Farmgate, Dhaka', '1512820790803-83ca734da794', false, 'Seven well known business books. Some pages have pencil notes. Sold together, not one by one.'],
  ['books', 'Old novels, box of 12', 1500, 'used', 'Nilkhet, Dhaka', '1495446815901-a7297e633e8d', false, 'Twelve English novels from my own shelf. Covers show their age but every page is there. A good start for a small library.'],
  ['fashion', 'Black leather biker jacket, size L', 4800, 'like-new', 'Bogura Sadar, Bogura', '1551028719-00167b16eac5', true, 'Heavy leather with a full lining. Worn on one winter trip. All zips work. Size L fits a chest of about 42 inches.'],
  ['fashion', 'Red running shoes, size 42', 3500, 'like-new', 'Tejgaon, Dhaka', '1542291026-7eec264c27ff', false, 'Light running shoes, worn twice. The size is too small for me. Soles are clean and the box is included.'],
  ['fashion', 'Blue jeans, five pairs', 2200, 'used', 'Narayanganj Sadar, Narayanganj', '1605518216938-7c31b7b14ad0', false, 'Five pairs, waist 32. Normal fading, no holes. Sold as one lot.'],
  ['home-appliances', 'Retro mint green fridge', 31000, 'used', 'Baridhara, Dhaka', '1571175443880-49e1d25b2bc5', true, 'Cools well and uses little power. The door handle was tightened recently. Height about five feet. You need your own transport.'],
  ['home-appliances', 'Front load washing machine, 7 kg', 22500, 'refurbished', 'Mymensingh Sadar, Mymensingh', '1626806787461-102c1bfaaea1', false, 'The drum bearing was replaced by a technician. Runs quietly now. The bill for the repair is available. Hose included.'],
  ['home-appliances', 'Countertop oven', 5500, 'used', 'Rangpur Sadar, Rangpur', '1574269909862-7e1d70bb8078', false, 'Bakes and toasts evenly. The inside was cleaned well. Two trays and the handle included.'],
  ['home-appliances', 'Classic metal kettle', 650, 'used', 'Barishal Sadar, Barishal', '1594213114663-d94db9b17125', false, 'Two litre kettle for a gas stove. A few marks outside, clean inside. No leaks.'],
];

const DEMO_USERS: { name: string; email: string; role: UserRole; sellerStatus?: SellerStatus; business?: [string, string] }[] = [
  { name: 'DeshiSwap Admin', email: 'admin@deshiswap.com', role: 'admin' },
  {
    name: 'Demo Seller',
    email: 'seller@deshiswap.com',
    role: 'seller',
    sellerStatus: 'approved',
    business: ['Demo Second Hand Shop', 'A demo shop with checked second-hand goods from all over Bangladesh.'],
  },
  { name: 'Demo Buyer', email: 'buyer@deshiswap.com', role: 'user' },
];

const seedCategories = async () => {
  const ids = new Map<string, Types.ObjectId>();
  for (const [slug, name, description, photoId] of CATEGORIES) {
    const category = await Category.findOneAndUpdate(
      { slug },
      { $setOnInsert: { name, description, image: photo(photoId), isActive: true } },
      { upsert: true, returnDocument: 'after' }
    );
    ids.set(slug, category._id);
  }
  console.log(`Categories ready: ${ids.size}`);
  return ids;
};

/** Creates the account the same way Better Auth does, so it can sign in on the website. */
const seedUsers = async (password: string) => {
  const { hashPassword } = await import('better-auth/crypto');
  const accounts = mongoose.connection.collection('accounts');

  for (const { name, email, role, sellerStatus, business } of DEMO_USERS) {
    if (await User.exists({ email })) {
      console.log(`Already there: ${email}`);
      continue;
    }
    const now = new Date();
    const _id = new Types.ObjectId();
    await User.collection.insertOne({
      _id,
      name,
      email,
      emailVerified: false,
      image: null,
      role,
      sellerStatus: sellerStatus ?? null,
      businessName: business?.[0] ?? null,
      businessDescription: business?.[1] ?? null,
      isBanned: false,
      wishlist: [],
      createdAt: now,
      updatedAt: now,
    } as never);
    await accounts.insertOne({
      userId: _id,
      accountId: _id.toString(),
      providerId: 'credential',
      password: await hashPassword(password),
      createdAt: now,
      updatedAt: now,
    });
    console.log(`Created: ${email} (${role})`);
  }
};

const seedListings = async (categories: Map<string, Types.ObjectId>) => {
  const seller = await User.findOne({ email: 'seller@deshiswap.com' }).lean();
  if (!seller || (await Listing.exists({ sellerId: seller._id }))) {
    console.log('Listings were already added');
    return;
  }

  const now = Date.now();
  const documents = LISTINGS.map(([category, title, price, condition, location, photoId, isFeatured, description], index) => ({
    title,
    description,
    images: [photo(photoId)],
    price,
    categoryId: categories.get(category),
    condition,
    location,
    sellerId: seller._id,
    status: 'approved',
    lastApprovedPrice: price,
    isFeatured,
    createdAt: new Date(now - index * 5 * 60 * 60 * 1000),
    updatedAt: new Date(now),
  }));
  await Listing.insertMany(documents, { timestamps: false });
  console.log(`Listings added: ${documents.length}`);
};

const main = async () => {
  const password = env.SEED_PASSWORD;
  if (!password || !/^(?=.*[a-z])(?=.*[A-Z]).{6,}$/.test(password)) {
    throw new Error('Set SEED_PASSWORD in .env first (6 or more characters, with an upper and a lower case letter)');
  }
  await connectDB();
  const categories = await seedCategories();
  await seedUsers(password);
  await seedListings(categories);
  console.log('Done. Sign in with these emails and your SEED_PASSWORD.');
};

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(disconnectDB);
