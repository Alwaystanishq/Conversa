import mongoose from "mongoose";

const postSchema = new mongoose.Schema(
  {
    author: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    content: {
      type: String,
      required: true,
      maxlength: 280,
      trim: true,
    },

    likes: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
      },
    ],
  },
  {
    timestamps: true,
  },
);

postSchema.index({ author: 1, createdAt: -1, _id: -1 });
postSchema.index({ likes: 1, createdAt: -1, _id: -1 });

const Post = mongoose.model("Post", postSchema);

export async function getPostsPage(filter, cursor) {
  if (cursor !== undefined) {
    if (typeof cursor !== "string") return null;
    const parts = cursor.split("_");
    const date = new Date(parts[0]);
    if (parts.length !== 2 || Number.isNaN(date.getTime()) || !/^[a-f0-9]{24}$/i.test(parts[1])) return null;
    filter = {
      ...filter,
      $or: [
        { createdAt: { $lt: date } },
        { createdAt: date, _id: { $lt: parts[1] } },
      ],
    };
  }

  const rows = await Post.find(filter)
    .sort({ createdAt: -1, _id: -1 })
    .limit(21)
    .populate("author", "name username bio");
  const posts = rows.slice(0, 20);
  const last = posts.at(-1);
  return {
    posts,
    nextCursor: rows.length > 20 ? `${last.createdAt.toISOString()}_${last._id}` : null,
  };
}

export default Post;
