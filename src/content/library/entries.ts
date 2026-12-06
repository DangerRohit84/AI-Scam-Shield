import {
  libraryEntriesSchema,
  type LibraryEntry,
} from "../../domain/schemas/content";
import type { ScamType } from "../../domain/schemas/result";

export const LIBRARY_CATEGORY_LABELS: Readonly<Record<ScamType, string>> = {
  phishing_message: "Phishing message",
  fraudulent_website: "Fraudulent website",
  fake_offer: "Fake offer",
  suspicious_email: "Suspicious email",
  social_engineering: "Social engineering",
};

/**
 * Twelve fictional case files, three or more per scam category. Every example
 * uses reserved .example domains and plain text only; no live phishing URL or
 * HTML is stored here.
 */
export const libraryEntries: readonly LibraryEntry[] = libraryEntriesSchema.parse([
  {
    slug: "bank-account-blocked-sms",
    title: "Your bank account is blocked SMS",
    category: "phishing_message",
    summary:
      "A text says your account is blocked and pushes a short verification link with a countdown.",
    redFlags: [
      "The message creates sudden fear about losing access to money.",
      "The link uses a lookalike hostname instead of the bank's official domain.",
      "It asks you to verify by entering an OTP or card details on a web page.",
    ],
    example: {
      text: "ALERT: Your account is blocked. Verify within 24 hours or funds will freeze.",
      url: "https://secure-bank-verify.example/account",
    },
    whyItWorks:
      "Banks rarely announce a freeze by link in a text message. The deadline stops you from pausing, and the fake page collects credentials that the real bank would never ask for by message.",
    actions: [
      "Do not open the link. Open your bank's official app instead.",
      "Call the number printed on your card or statement, not one from the message.",
    ],
    verificationSteps: [
      "Open the installed banking app and check for a real alert.",
      "Type the bank's official address yourself in a new browser tab.",
    ],
    reportKeys: ["in_cybercrime"],
    relatedQuizIds: ["q-otp-bank-sms"],
  },
  {
    slug: "kyc-expiry-link",
    title: "KYC expiry notice with an update link",
    category: "phishing_message",
    summary:
      "A message warns that KYC has expired and offers a link to re-verify identity details.",
    redFlags: [
      "The message asks for identity documents through an unsolicited link.",
      "It uses urgency and a threat that the account will stop working.",
      "The sender address or number does not match official bank channels.",
    ],
    example: {
      text: "Dear customer, your KYC has expired. Update now to keep your account active.",
      url: "https://kyc-update.example/verify",
    },
    whyItWorks:
      "KYC is a familiar banking task, so the request feels routine. The page then collects a full identity pack, which can be used for fraud elsewhere.",
    actions: [
      "Update KYC only inside the official app or at a branch.",
      "Do not send photos of documents through a link in a message.",
    ],
    verificationSteps: [
      "Check the bank's official website for KYC guidance.",
      "Visit a branch or use the app you already installed.",
    ],
    reportKeys: ["in_cybercrime"],
    relatedQuizIds: ["q-otp-bank-sms"],
  },
  {
    slug: "fake-customer-care-otp",
    title: "Fake customer care call asking for an OTP",
    category: "social_engineering",
    summary:
      "A caller claims to be support, says a transaction is stuck, and asks for the OTP you just received.",
    redFlags: [
      "The caller asks for a one-time code or card code.",
      "They create urgency about a payment or account problem.",
      "They try to keep you on the call while you act.",
    ],
    example: {
      text: "I am from support. To reverse the failed payment, read me the OTP on your phone now.",
    },
    whyItWorks:
      "The caller sounds helpful and already knows a little about you. The OTP is the last lock on your account, and sharing it hands over control.",
    actions: [
      "Never share an OTP, PIN, password, or card code with anyone.",
      "Hang up and call the official support number yourself.",
    ],
    verificationSteps: [
      "Open the official app and check the transaction yourself.",
      "Call the number from the official website or card.",
    ],
    reportKeys: ["in_cybercrime", "in_sancharsaathi"],
    relatedQuizIds: ["q-remote-access", "q-secrecy-pressure"],
  },
  {
    slug: "lookalike-bank-site",
    title: "Lookalike bank website with a login box",
    category: "fraudulent_website",
    summary:
      "A search result or ad copies a bank's design but uses a slightly different domain and asks for full login details.",
    redFlags: [
      "The hostname adds a word such as secure or verify before the brand.",
      "The page asks for an OTP, PIN, and password together.",
      "Links on the page point to broken or unrelated addresses.",
    ],
    example: {
      text: "Welcome back. Sign in to view your account.",
      url: "https://secure-bank-login.example/sign-in",
    },
    whyItWorks:
      "Visual familiarity is powerful. A small hostname change is easy to miss on a phone, and a login form feels like the normal next step.",
    actions: [
      "Close the page and type the bank's official address yourself.",
      "Use the installed app for account access.",
    ],
    verificationSteps: [
      "Compare the hostname character by character with the official domain.",
      "Reach the bank through a bookmark you created earlier.",
    ],
    reportKeys: ["in_cybercrime", "global_safebrowsing"],
    relatedQuizIds: ["q-lookalike-domain"],
  },
  {
    slug: "parcel-fee-site",
    title: "Parcel held for a small delivery fee",
    category: "fraudulent_website",
    summary:
      "A delivery message says a parcel is held and requests a small fee on a page that also asks for card details.",
    redFlags: [
      "A small fee is requested before any delivery detail is confirmed.",
      "The page collects full card data, including the CVV.",
      "The tracking link uses a domain unrelated to any courier.",
    ],
    example: {
      text: "Your parcel is held. Pay the redelivery fee to release it today.",
      url: "https://parcel-release.example/pay",
    },
    whyItWorks:
      "The amount is low enough to feel harmless, so people do not stop to question it. The real goal is the card data, not the fee.",
    actions: [
      "Track parcels only through the courier's official app or website.",
      "Do not enter card details on a page reached from a message link.",
    ],
    verificationSteps: [
      "Look up the courier independently and enter the tracking number there.",
      "Ask the sender for the courier name through a channel you already use.",
    ],
    reportKeys: ["in_cybercrime", "global_safebrowsing"],
    relatedQuizIds: ["q-lookalike-domain"],
  },
  {
    slug: "lottery-winner-fee",
    title: "You won a lottery and must pay a release fee",
    category: "fake_offer",
    summary:
      "A message claims a large prize and asks for a processing fee, tax, or deposit before release.",
    redFlags: [
      "You are told you won a draw you do not remember entering.",
      "A payment is required before receiving the prize.",
      "The message pushes you to act before the offer expires.",
    ],
    example: {
      text: "Congratulations! You won 25 lakh. Pay the processing fee today to release the prize.",
    },
    whyItWorks:
      "A sudden windfall is exciting, and the small fee feels like a reasonable step. Legitimate prizes do not require an advance payment.",
    actions: [
      "Do not pay any fee to claim a prize.",
      "Check the lottery or brand through its official website before responding.",
    ],
    verificationSteps: [
      "Search for the organisation independently and look for official contact details.",
      "Ask a trusted person to review the message before you act.",
    ],
    reportKeys: ["in_cybercrime", "in_sancharsaathi"],
    relatedQuizIds: ["q-prize-fee"],
  },
  {
    slug: "work-from-home-deposit",
    title: "Work-from-home job that needs a security deposit",
    category: "fake_offer",
    summary:
      "A recruiter offers easy part-time work and asks for a refundable deposit or training fee before onboarding.",
    redFlags: [
      "A job offer requires money from you before you start.",
      "The pay is unusually high for simple tasks.",
      "Communication moves to a personal chat app immediately.",
    ],
    example: {
      text: "Earn 3000 rupees daily from home. Pay the refundable joining deposit to get tasks.",
    },
    whyItWorks:
      "The offer matches a real need for income. The deposit feels recoverable, and the daily earnings promise keeps hope ahead of doubt.",
    actions: [
      "Do not pay a deposit, training fee, or equipment charge to get a job.",
      "Verify the employer through its official careers page.",
    ],
    verificationSteps: [
      "Search the company's official website and call a published number.",
      "Ask for an offer letter on company letterhead before sharing documents.",
    ],
    reportKeys: ["in_cybercrime"],
    relatedQuizIds: ["q-job-deposit"],
  },
  {
    slug: "guaranteed-investment-returns",
    title: "Guaranteed high returns from a trading group",
    category: "fake_offer",
    summary:
      "A group chat promises fixed daily profits and shows screenshots of withdrawals to build trust.",
    redFlags: [
      "The return is described as guaranteed and unusually high.",
      "The group blocks questions or removes people who ask for proof.",
      "Money is requested through personal accounts or wallets.",
    ],
    example: {
      text: "Join our VIP plan for guaranteed 8 percent daily returns. Limited seats today.",
    },
    whyItWorks:
      "Social proof and small early withdrawals create confidence. The structure depends on new deposits paying earlier members until it collapses.",
    actions: [
      "Do not transfer money to an individual based on chat promises.",
      "Check whether the platform is registered with a financial regulator.",
    ],
    verificationSteps: [
      "Search the regulator's public register for the firm's name.",
      "Ask an independent financial adviser before investing.",
    ],
    reportKeys: ["in_cybercrime", "in_sancharsaathi"],
    relatedQuizIds: ["q-prize-fee"],
  },
  {
    slug: "supplier-invoice-change",
    title: "Supplier email changes bank account details",
    category: "suspicious_email",
    summary:
      "An email that looks like a known supplier asks you to send future payments to a new account.",
    redFlags: [
      "The payment details changed without a phone call or signed document.",
      "The reply-to address differs from the visible sender.",
      "The message urges immediate payment to avoid a service cut.",
    ],
    example: {
      text: "Please update our bank details and send the pending invoice today to avoid delay.",
    },
    whyItWorks:
      "The request arrives inside an existing business relationship. Staff want to keep operations running, so a payment change can slip through.",
    actions: [
      "Confirm account changes by calling a known supplier number.",
      "Require dual approval for any bank detail change.",
    ],
    verificationSteps: [
      "Call the supplier using a number from your own records.",
      "Compare the email address with previous legitimate invoices.",
    ],
    reportKeys: ["in_cybercrime"],
    relatedQuizIds: ["q-invoice-change"],
  },
  {
    slug: "payroll-attachment-email",
    title: "Payroll update email with an unexpected attachment",
    category: "suspicious_email",
    summary:
      "Staff receive a payroll notice with an attachment that asks them to sign in again.",
    redFlags: [
      "The email asks you to sign in through an attached file.",
      "The sender domain is not the organisation's official domain.",
      "The message threatens a missed salary if you do not act quickly.",
    ],
    example: {
      text: "Open the attached salary revision file and confirm your login before payroll closes.",
    },
    whyItWorks:
      "Payroll is personal and time-sensitive. The attachment creates a pause in judgement, and the login page captures the work password.",
    actions: [
      "Do not open unexpected payroll attachments.",
      "Confirm payroll changes with your internal HR channel.",
    ],
    verificationSteps: [
      "Open the payroll system from your usual bookmark.",
      "Ask HR through the internal directory whether the email is genuine.",
    ],
    reportKeys: ["in_cybercrime"],
    relatedQuizIds: ["q-invoice-change"],
  },
  {
    slug: "family-emergency-transfer",
    title: "Family emergency message asking for a transfer",
    category: "social_engineering",
    summary:
      "A message from a familiar name says there is an emergency and asks for money urgently.",
    redFlags: [
      "The sender asks for secrecy or immediate action.",
      "The story makes it hard to verify, such as being in a hospital without signal.",
      "Payment goes to a new account or a wallet, not a known family account.",
    ],
    example: {
      text: "It is me. I am in trouble and cannot talk. Send money to this account now and do not tell anyone.",
    },
    whyItWorks:
      "Emotional urgency overrides careful checking. A cloned profile or new number can look convincing when you are worried.",
    actions: [
      "Call the person on a number you already know before sending anything.",
      "Do not let anyone pressure you into secrecy.",
    ],
    verificationSteps: [
      "Call another family member who can confirm the situation.",
      "Verify the account name against someone you already know.",
    ],
    reportKeys: ["in_cybercrime", "in_sancharsaathi"],
    relatedQuizIds: ["q-secrecy-pressure"],
  },
  {
    slug: "romance-emergency",
    title: "Online romance that turns into an emergency loan",
    category: "social_engineering",
    summary:
      "An online relationship moves quickly, then a medical or travel emergency leads to a request for money.",
    redFlags: [
      "The person avoids video calls or meeting in real life.",
      "The relationship becomes intense very quickly.",
      "A sudden crisis needs money through unusual channels.",
    ],
    example: {
      text: "I need the hospital fee today. Please send it by gift card and do not tell your family.",
    },
    whyItWorks:
      "An emotional bond makes the request feel like helping someone you love. Isolation and urgency reduce the chance of outside advice.",
    actions: [
      "Do not send money or gift card codes to someone you have not met.",
      "Talk to a trusted friend or family member before helping.",
    ],
    verificationSteps: [
      "Reverse-search the profile photo and check the story independently.",
      "Propose a video call with a trusted person present before any payment.",
    ],
    reportKeys: ["in_cybercrime", "in_sancharsaathi"],
    relatedQuizIds: ["q-secrecy-pressure"],
  },
]);

export function getLibraryEntry(slug: string): LibraryEntry | undefined {
  return libraryEntries.find((entry) => entry.slug === slug);
}
