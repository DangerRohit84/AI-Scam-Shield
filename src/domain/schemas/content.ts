import { z } from "zod";

import { reportLinkKeySchema, scamTypeSchema } from "./result";

const HTML_TAG_PATTERN = /<[a-z!/][^>]*>/i;
const URL_TOKEN_PATTERN = /\bhttps?:\/\/[^\s<>"'`]+/gi;

/** Plain text: required, bounded, and free of HTML tags. */
function plainText(maxLength: number) {
  return z
    .string()
    .min(1)
    .max(maxLength)
    .refine((value) => !HTML_TAG_PATTERN.test(value), {
      message: "must not contain HTML tags",
    });
}

function urlHostname(value: string): string | null {
  try {
    return new URL(value).hostname.toLowerCase();
  } catch {
    return null;
  }
}

function isReservedExampleHostname(hostname: string): boolean {
  return hostname === "example" || hostname.endsWith(".example");
}

function isReservedExampleUrl(value: string): boolean {
  const hostname = urlHostname(value);
  return hostname !== null && isReservedExampleHostname(hostname);
}

function containsNonExampleUrl(value: string): boolean {
  for (const match of value.matchAll(URL_TOKEN_PATTERN)) {
    const hostname = urlHostname(match[0]);
    if (hostname === null || !isReservedExampleHostname(hostname)) {
      return true;
    }
  }

  return false;
}

const exampleTextSchema = plainText(1_000).refine(
  (value) => !containsNonExampleUrl(value),
  { message: "example text must only contain .example URLs" },
);

const libraryExampleSchema = z
  .object({
    text: exampleTextSchema,
    url: z
      .url()
      .max(500)
      .refine(isReservedExampleUrl, {
        message: "example URLs must use a .example domain",
      })
      .optional(),
  })
  .strict();

const slugSchema = z
  .string()
  .min(1)
  .max(80)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, {
    message: "must be a lowercase kebab-case slug",
  });

export const libraryEntrySchema = z
  .object({
    slug: slugSchema,
    title: plainText(120),
    category: scamTypeSchema,
    summary: plainText(300),
    redFlags: z.array(plainText(200)).min(3).max(6),
    example: libraryExampleSchema,
    whyItWorks: plainText(600),
    actions: z.array(plainText(200)).min(1).max(6),
    verificationSteps: z.array(plainText(200)).min(1).max(5),
    reportKeys: z.array(reportLinkKeySchema).max(3),
    relatedQuizIds: z.array(z.string().min(1).max(64)).max(3),
  })
  .strict();
export type LibraryEntry = z.infer<typeof libraryEntrySchema>;

export const quizCategorySchema = z.union([
  scamTypeSchema,
  z.literal("benign"),
]);
export type QuizCategory = z.infer<typeof quizCategorySchema>;

const quizOptionSchema = z
  .object({
    id: z.string().min(1).max(16),
    label: plainText(240),
  })
  .strict();

export const quizQuestionSchema = z
  .object({
    id: z.string().min(1).max(64),
    category: quizCategorySchema,
    scenario: plainText(800),
    options: z.array(quizOptionSchema).min(3).max(4),
    correctOptionId: z.string().min(1).max(16),
    explanation: plainText(600),
    signalIds: z.array(z.string().min(1).max(64)).max(4),
  })
  .strict()
  .superRefine((question, ctx) => {
    const optionIds = new Set<string>();

    question.options.forEach((option, index) => {
      if (optionIds.has(option.id)) {
        ctx.addIssue({
          code: "custom",
          path: ["options", index, "id"],
          message: "option IDs must be unique",
        });
      }
      optionIds.add(option.id);
    });

    if (!optionIds.has(question.correctOptionId)) {
      ctx.addIssue({
        code: "custom",
        path: ["correctOptionId"],
        message: "must reference one of the options",
      });
    }
  });
export type QuizQuestion = z.infer<typeof quizQuestionSchema>;

/** Collection validation adds uniqueness that single-item schemas cannot. */
export const libraryEntriesSchema = z
  .array(libraryEntrySchema)
  .superRefine((entries, ctx) => {
    const seen = new Set<string>();

    entries.forEach((entry, index) => {
      if (seen.has(entry.slug)) {
        ctx.addIssue({
          code: "custom",
          path: [index, "slug"],
          message: "library slugs must be unique",
        });
      }
      seen.add(entry.slug);
    });
  });

export const quizQuestionsSchema = z
  .array(quizQuestionSchema)
  .superRefine((questions, ctx) => {
    const seen = new Set<string>();

    questions.forEach((question, index) => {
      if (seen.has(question.id)) {
        ctx.addIssue({
          code: "custom",
          path: [index, "id"],
          message: "quiz question IDs must be unique",
        });
      }
      seen.add(question.id);
    });
  });
