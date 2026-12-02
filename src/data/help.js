// Text for the FAQs (/faqs) and Delivery & Returns (/delivery-returns) pages.
// Facts the site itself enforces (fees, payment, account steps) come from the code so they stay in step.
// ⚠️ Shop policies marked "POLICY" are sensible starting points — confirm them before launch.
import { DELIVERY_FEE } from "./shipping";
import { tradingHours } from "./contact";
import { contact } from "./footer";
import { MAX_QTY } from "@/lib/checkout/pricing";

const naira = (n) => `₦${n.toLocaleString("en-NG")}`;
export const storeAddress = contact.address.join(", ");
export const storeHours = tradingHours.map((t) => `${t.hours} (${t.days})`).join(", ");

// POLICY: how long customers have to report a problem / return an item.
export const RETURN_DAYS = 7;

// FAQ groups: { title, items: [{ q, a }] }. Answers are plain text; [label](/path) becomes a link.
export const faqGroups = [
  {
    title: "Ordering & payment",
    items: [
      { q: "Do I need an account to order?", a: "Yes. [Create an account](/signup) or [sign in](/signin) before checkout. It lets you follow your orders, save your delivery address and pay for an order later if you need to." },
      {
        q: "How can I pay?",
        a: "Payments are handled by Paystack, a secure Nigerian payment service. You can pay by card, bank transfer, USSD or your bank's app. Your card details go straight to Paystack and are never stored by Digicon.",
      },
      {
        q: "My payment failed or I closed the payment page. What now?",
        a: "Your order is still saved. Go to [My Account → Orders](/account?tab=orders), open the order and press \"Pay now\" (or \"Try again\"). You haven't been charged for a payment that didn't go through.",
      },
      { q: "Will I get a receipt?", a: "Yes. As soon as your payment is confirmed we email you a receipt with your order number and payment reference. You can also see the order any time in [My Account → Orders](/account?tab=orders)." },
      { q: "Can I use a discount code?", a: "Yes. Enter your code at checkout and the discount is taken off before you pay." },
      { q: "Is there a limit on how many I can buy?", a: `You can order up to ${MAX_QTY} of each item in one order, as long as enough are in stock. For larger orders, please [contact us](/contact).` },
      { q: "A product says \"Out of stock\". Will it be back?", a: "We restock popular gadgets regularly. Check back soon, or [send us a message](/contact) and we'll let you know when it's available." },
    ],
  },
  {
    title: "Delivery & pickup",
    items: [
      { q: "How much is delivery?", a: `Home delivery costs ${naira(DELIVERY_FEE)}, and picking up from our Ikeja store is free. The fee is shown in your order summary before you pay.` },
      { q: "Where can I pick up my order?", a: `From our store at ${storeAddress}. Opening hours: ${storeHours}. Please bring your order number.` },
      { q: "How do I track my order?", a: "Go to [My Account → Orders](/account?tab=orders). Each order shows where it is: Pending (awaiting payment), Processing, On its way, or Delivered." },
      { q: "Can I change my delivery address?", a: "If your order hasn't shipped yet, [contact us](/contact) with your order number and we'll update it. You can change the address saved on your account in [My Account](/account)." },
    ],
  },
  {
    title: "Returns & warranty",
    items: [
      { q: "My item arrived damaged or faulty. What should I do?", a: `Contact us within ${RETURN_DAYS} days of delivery with your order number and a photo of the problem. See [Delivery & Returns](/delivery-returns) for the full details.` },
      { q: "Do your products come with a warranty?", a: "Where a product has a warranty, it's listed in the product's details. Keep your order email as proof of purchase." },
      { q: "How do refunds work?", a: "Approved refunds go back to the way you paid, through Paystack. Your order will show as Refunded once it's done." },
    ],
  },
  {
    title: "Your account",
    items: [
      { q: "I forgot my password.", a: "Use [Forgot password](/forgot-password). We'll email you a link to choose a new one. It works once and expires after 30 minutes." },
      { q: "I got a \"welcome back\" email I didn't expect.", a: "We email you each time someone signs in to your account. If it wasn't you, [reset your password](/forgot-password) straight away; that signs your account out on every device." },
      { q: "How do I stop newsletter emails?", a: "Click \"Unsubscribe\" at the bottom of any newsletter email. Order emails and receipts will still reach you." },
    ],
  },
];

// Delivery & Returns sections: { id, title, paragraphs: [string], list?: [string] }. Same [label](/path) links.
export const deliveryReturns = [
  {
    id: "delivery",
    title: "Delivery",
    paragraphs: [
      `Home delivery costs ${naira(DELIVERY_FEE)} per order and is added to your order summary before you pay.`,
      "We start preparing your order as soon as your payment is confirmed. When it leaves us, it shows as \"On its way\" in [My Account → Orders](/account?tab=orders), and as \"Delivered\" once it reaches you.",
      "Please make sure your phone number is correct at checkout, as our delivery partner may call you to arrange delivery.",
    ],
  },
  {
    id: "pickup",
    title: "Store pickup (free)",
    paragraphs: [
      `Choose \"Pick up\" at checkout to collect your order for free from ${storeAddress}.`,
      `Opening hours: ${storeHours}. Please bring your order number; we may ask for ID matching the name on the order.`,
    ],
  },
  {
    id: "returns",
    title: "Returns", // POLICY
    paragraphs: [`If something isn't right with your order, we're here to help. Contact us within ${RETURN_DAYS} days of delivery or pickup if your item:`],
    list: ["arrived damaged,", "is faulty or doesn't work as described, or", "isn't what you ordered."],
    after: [
      "To be accepted for return, items should be in their original packaging with all accessories, manuals and free gifts included.",
      "For hygiene and security reasons, we can't accept returns of items that have been used without a fault, opened earphones or screen protectors, or devices that have been unlocked or had their software modified.",
    ],
  },
  {
    id: "refunds",
    title: "Refunds", // POLICY
    paragraphs: [
      "Once we've received and checked a returned item, we'll repair it, replace it or refund you. Refunds go back to the way you paid, through Paystack, and your order will show as \"Refunded\".",
      "Banks can take a few working days to show the money in your account after we've sent the refund.",
    ],
  },
  {
    id: "cancel",
    title: "Cancelling an order",
    paragraphs: [
      "Orders that haven't been paid for don't need cancelling; they simply won't be sent. If you've paid and want to cancel before your order ships, [contact us](/contact) with your order number as soon as possible.",
    ],
  },
  {
    id: "help",
    title: "How to start a return",
    paragraphs: [
      "[Send us a message](/contact#get-in-touch) with your order number, the item, and what's wrong (a photo helps). We'll reply with the next steps.",
    ],
  },
];
