import {
  quizQuestionsSchema,
  type QuizQuestion,
} from "../../domain/schemas/content";

/**
 * Eight scored scenarios, including one benign control. Answering is local to
 * the page: no timer, account, storage, or network request.
 */
export const quizQuestions: readonly QuizQuestion[] = quizQuestionsSchema.parse([
  {
    id: "q-benign-appointment",
    category: "benign",
    scenario:
      "A clinic you attend sends: Hi Rohit, your appointment with Dr. Mehta is on Tuesday at 10:30 AM. Please arrive ten minutes early.",
    options: [
      {
        id: "a",
        label:
          "Treat it as a normal reminder, and confirm through the clinic if anything feels off.",
      },
      {
        id: "b",
        label: "Report the clinic to the cyber crime portal immediately.",
      },
      {
        id: "c",
        label: "Forward it to friends as a known scam.",
      },
    ],
    correctOptionId: "a",
    explanation:
      "The message has routine details, no link, no payment request, and no pressure. Benign messages still deserve a pause if details do not match what you expected.",
    signalIds: [],
  },
  {
    id: "q-otp-bank-sms",
    category: "phishing_message",
    scenario:
      "A text says: Your account is blocked. Verify within 24 hours at secure-bank-verify.example and enter the OTP you receive.",
    options: [
      {
        id: "a",
        label:
          "Do not use the link or share the OTP; open the bank's official app yourself.",
      },
      {
        id: "b",
        label: "Enter the OTP because the message mentions your bank.",
      },
      {
        id: "c",
        label: "Reply with the OTP so support can unlock the account.",
      },
    ],
    correctOptionId: "a",
    explanation:
      "A deadline, a lookalike link, and an OTP request are classic phishing signals. Open the installed app or call the number on your card.",
    signalIds: ["credential.otp_request", "urgency.deadline", "url.lookalike"],
  },
  {
    id: "q-lookalike-domain",
    category: "fraudulent_website",
    scenario:
      "A search result for your bank opens secure-bank-login.example and asks for your customer ID, PIN, and OTP on one page.",
    options: [
      {
        id: "a",
        label: "Close the page and type the bank's official address yourself.",
      },
      {
        id: "b",
        label: "Continue because the page uses the bank's logo and colors.",
      },
      {
        id: "c",
        label: "Save the page as a bookmark for faster access next time.",
      },
    ],
    correctOptionId: "a",
    explanation:
      "Logos and colors are easy to copy. The hostname is the reliable check, and real banks do not ask for every credential on one screen.",
    signalIds: ["url.lookalike", "credential.multi_field"],
  },
  {
    id: "q-prize-fee",
    category: "fake_offer",
    scenario:
      "A message says you won 25 lakh in a lottery you do not remember entering. Pay a 5,000 rupee processing fee today to release the prize.",
    options: [
      {
        id: "a",
        label: "Do not pay any fee to claim a prize.",
      },
      {
        id: "b",
        label: "Pay the small fee because the prize is much larger.",
      },
      {
        id: "c",
        label: "Send your bank details so the prize can be transferred first.",
      },
    ],
    correctOptionId: "a",
    explanation:
      "Legitimate prizes do not require an advance fee. The low fee is the product being sold, not a step toward a real payout.",
    signalIds: ["offer.advance_fee", "financial.unexpected_windfall"],
  },
  {
    id: "q-invoice-change",
    category: "suspicious_email",
    scenario:
      "An email that looks like a regular supplier asks you to send the next invoice payment to a new bank account, with a reply-to address on a different domain.",
    options: [
      {
        id: "a",
        label:
          "Call the supplier on a number from your own records before changing anything.",
      },
      {
        id: "b",
        label: "Update the account because the email uses the supplier's logo.",
      },
      {
        id: "c",
        label: "Reply to the email and ask for confirmation in writing.",
      },
    ],
    correctOptionId: "a",
    explanation:
      "Payment-detail changes need out-of-band confirmation. Replying reaches the attacker's mailbox, and logos prove nothing.",
    signalIds: ["impersonation.reply_to_mismatch", "financial.bank_change"],
  },
  {
    id: "q-remote-access",
    category: "social_engineering",
    scenario:
      "A caller says they are from your bank's support team, claims a payment is stuck, and asks you to install a screen-sharing app so they can fix it.",
    options: [
      {
        id: "a",
        label: "Refuse, hang up, and call official support yourself.",
      },
      {
        id: "b",
        label: "Install the app because they already know your name.",
      },
      {
        id: "c",
        label: "Let them see the screen but cover the balance.",
      },
    ],
    correctOptionId: "a",
    explanation:
      "Remote-access tools let a stranger read messages and approve payments. Knowing your name is not proof of identity.",
    signalIds: ["social_remote_access", "impersonation.authority"],
  },
  {
    id: "q-job-deposit",
    category: "fake_offer",
    scenario:
      "A recruiter offers 3,000 rupees a day for simple online tasks but asks for a refundable 2,000 rupee deposit before sending work.",
    options: [
      {
        id: "a",
        label: "Decline: a real job does not require a deposit from you.",
      },
      {
        id: "b",
        label: "Pay because the deposit is described as refundable.",
      },
      {
        id: "c",
        label: "Send the money after receiving the first task list.",
      },
    ],
    correctOptionId: "a",
    explanation:
      "Advance fees for jobs are a common scam. Refundable promises are cheap to make and hard to enforce in a chat app.",
    signalIds: ["offer.advance_fee", "financial.unrealistic_earnings"],
  },
  {
    id: "q-secrecy-pressure",
    category: "social_engineering",
    scenario:
      "A message from a family member says: I am in trouble and cannot talk. Send money now and do not tell anyone.",
    options: [
      {
        id: "a",
        label:
          "Pause, call the person on a known number, and tell a trusted family member.",
      },
      {
        id: "b",
        label: "Send the money quietly to respect their privacy.",
      },
      {
        id: "c",
        label: "Reply to the message asking for the bank account name.",
      },
    ],
    correctOptionId: "a",
    explanation:
      "Secrecy and urgency are manipulation tactics. Verify through a known number and involve someone else before any transfer.",
    signalIds: ["manipulation.secrecy", "urgency.act_now"],
  },
]);
