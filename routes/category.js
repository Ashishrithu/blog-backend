import express from "express";
const router = express.Router();

const DEFAULT_CATEGORIES = ["Technology", "Lifestyle", "Travel", "Food", "Education"];

router.get("/", (req, res) => {
  res.json(DEFAULT_CATEGORIES);
});

export default router;