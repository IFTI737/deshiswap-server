/** What the assistant may say about our rules. Keep it in line with the terms page. */
const FAQ = [
  ['How do I buy a product?', 'Open the listing, press Buy Now, enter the delivery address and pay by card. You need an account to buy.'],
  ['How can I pay?', 'Payments are made online by card through Stripe, in Bangladeshi Taka (BDT). There is no cash on delivery. DeshiSwap never sees or stores card numbers.'],
  ['What happens after I pay?', 'The order is confirmed, the seller ships the product, and the buyer marks it as delivered after checking it. The buyer can follow the order in the dashboard and download a PDF receipt.'],
  ['Can two people buy the same product?', 'No. A product is reserved for one buyer for about 30 minutes while that buyer pays.'],
  ['How do refunds work?', 'A buyer can ask for a refund on a paid order from the order page and must give a reason. An admin reads it and decides. An approved refund goes back to the card that was used.'],
  ['How do I start selling?', 'Register as a seller, or use Become a Seller with an existing account. Add a business name, a description and an NID or business document. An admin reviews the application. Only approved sellers can create listings.'],
  ['How do I create a listing?', 'An approved seller opens Create Listing in the dashboard and adds photos, a title, a description, a price, a category, the condition and the location. An admin checks every new listing and every edit before buyers can see it.'],
  ['Who can leave a review?', 'Only the buyer of a delivered order, once per order.'],
  ['What do the conditions mean?', 'New: never used. Like new: hardly used, with no visible damage. Used: normal signs of use, described by the seller. Refurbished: repaired or serviced and working again.'],
  ['What may not be sold?', 'Weapons, medicine, stolen goods, fake documents, live animals and anything illegal in Bangladesh.'],
  ['How do I stay safe?', 'Pay only through DeshiSwap, read the full description, look at all the photos, and mark an order as delivered only after checking the product.'],
  ['Can I save a product for later?', 'Yes. Signed-in users can press the heart on a listing to add it to the wishlist, and they get a notification when its price drops.'],
  ['Who can see my data?', 'A seller sees the delivery address only after payment. NID documents are visible only to admins.'],
] as const;

export const FAQ_TEXT = FAQ.map(([question, answer]) => `Q: ${question}\nA: ${answer}`).join('\n');
