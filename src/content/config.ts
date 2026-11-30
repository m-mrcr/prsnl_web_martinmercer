import { defineCollection, z } from "astro:content";
import { glob } from "astro/loaders";

const blog = defineCollection({
  schema: z.object({
    title: z.string(),
    date: z.date(),
    description: z.string(),
  }),
});

// Wish lists for the Christmas page: one text file each.
const wishlists = defineCollection({
  loader: glob({ pattern: "*.md", base: "./src/content/wishlists" }),
  schema: z.object({
    title: z.string(),
    order: z.number().default(100),
  }),
});

export const collections = {
  blog,
  wishlists,
};
