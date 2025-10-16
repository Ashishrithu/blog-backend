import express from "express";
import Blog from "../models/Blog.js";
import User from "../models/User.js";
import auth from "../middleware/auth.js";
import multer from "multer";
import path from "path";
import fs from "fs";

const router = express.Router();

// Multer setup
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const dir = "uploads";
    if (!fs.existsSync(dir)) fs.mkdirSync(dir);
    cb(null, dir);
  },
  filename: (req, file, cb) => {
    cb(null, Date.now() + "-" + file.originalname.replace(/\s+/g, "_"));
  },
});
const upload = multer({ storage });

// Create blog
router.post("/", auth, upload.single("image"), async (req, res) => {
  try {
    const { title, description, category, tags } = req.body;
    const image = req.file ? req.file.path : "";
    if (!title || !description || !category)
      return res.status(400).json({ error: "Missing fields" });
    const blog = await Blog.create({
      title,
      description,
      category,
      tags: tags ? tags.split(",").map((t) => t.trim()) : [],
      image,
      author: req.user.id,
    });
    res.json(blog);
  } catch (e) {
    res.status(500).json({ error: "Failed to create blog" });
  }
});

// Get all blogs (optionally by category or search)
router.get("/", async (req, res) => {
  try {
    const { category, search } = req.query;
    let filter = {};

    if (category && search) {
      filter = {
        $and: [
          { category },
          { title: { $regex: search, $options: "i" } }
        ]
      };
    } else if (category) {
      filter = { category };
    } else if (search) {
      filter = { title: { $regex: search, $options: "i" } };
    }

    const blogs = await Blog.find(filter)
      .populate("author", "name picture")
      .sort({ createdAt: -1 });
    res.json(blogs);
  } catch (e) {
    res.status(500).json({ error: "Failed to fetch blogs" });
  }
});

// Get only blogs by the logged-in user
router.get("/my-blogs", auth, async (req, res) => {
  try {
    const blogs = await Blog.find({ author: req.user.id })
      .populate("author", "name picture")
      .sort({ createdAt: -1 });
    res.json(blogs);
  } catch (e) {
    res.status(500).json({ error: "Failed to fetch user's blogs" });
  }
});

// Get single blog
router.get("/:id", async (req, res) => {
  try {
    const blog = await Blog.findById(req.params.id)
      .populate("author", "name picture")
      .populate("comments.user", "name picture");
    if (!blog) return res.status(404).json({ error: "Blog not found" });
    res.json(blog);
  } catch (e) {
    res.status(500).json({ error: "Failed to fetch blog" });
  }
});

// Update blog
router.put("/:id", auth, upload.single("image"), async (req, res) => {
  try {
    const blog = await Blog.findById(req.params.id);
    if (!blog) return res.status(404).json({ error: "Blog not found" });
    if (blog.author.toString() !== req.user.id)
      return res.status(403).json({ error: "Not authorized" });

    const { title, description, category, tags } = req.body;
    if (title) blog.title = title;
    if (description) blog.description = description;
    if (category) blog.category = category;
    if (tags) blog.tags = tags.split(",").map((t) => t.trim());
    if (req.file) blog.image = req.file.path;
    await blog.save();
    res.json(blog);
  } catch (e) {
    res.status(500).json({ error: "Failed to update blog" });
  }
});

// Delete blog
router.delete("/:id", auth, async (req, res) => {
  try {
    const blog = await Blog.findById(req.params.id);
    if (!blog) return res.status(404).json({ error: "Blog not found" });
    if (blog.author.toString() !== req.user.id)
      return res.status(403).json({ error: "Not authorized" });
    await blog.deleteOne();
    res.json({ message: "Blog deleted" });
  } catch (e) {
    res.status(500).json({ error: "Failed to delete blog" });
  }
});

// Like blog
router.post("/:id/like", auth, async (req, res) => {
  try {
    const blog = await Blog.findById(req.params.id);
    if (!blog) return res.status(404).json({ error: "Blog not found" });
    if (!blog.likes.includes(req.user.id)) {
      blog.likes.push(req.user.id);
      await blog.save();
    }
    res.json({ likes: blog.likes.length });
  } catch (e) {
    res.status(500).json({ error: "Failed to like blog" });
  }
});

// Unlike blog
router.post("/:id/unlike", auth, async (req, res) => {
  try {
    const blog = await Blog.findById(req.params.id);
    if (!blog) return res.status(404).json({ error: "Blog not found" });
    blog.likes = blog.likes.filter((id) => id.toString() !== req.user.id);
    await blog.save();
    res.json({ likes: blog.likes.length });
  } catch (e) {
    res.status(500).json({ error: "Failed to unlike blog" });
  }
});

// Add comment
router.post("/:id/comment", auth, async (req, res) => {
  try {
    const blog = await Blog.findById(req.params.id);
    if (!blog) return res.status(404).json({ error: "Blog not found" });
    const { text } = req.body;
    if (!text) return res.status(400).json({ error: "No comment text" });
    blog.comments.push({ user: req.user.id, text });
    await blog.save();
    await blog.populate("comments.user", "name picture");
    res.json(blog.comments);
  } catch (e) {
    res.status(500).json({ error: "Failed to add comment" });
  }
});

// Delete comment (FIXED: added try/catch)
router.delete("/:id/comment/:commentId", auth, async (req, res) => {
  try {
    const blog = await Blog.findById(req.params.id);
    if (!blog) return res.status(404).json({ error: "Blog not found" });
    const comment = blog.comments.id(req.params.commentId);
    if (!comment) return res.status(404).json({ error: "Comment not found" });
    if (comment.user.toString() !== req.user.id)
      return res.status(403).json({ error: "Not authorized" });
    comment.remove();
    await blog.save();
    res.json({ message: "Comment deleted" });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "Failed to delete comment" });
  }
});

export default router;