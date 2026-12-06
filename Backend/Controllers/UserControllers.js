import mongoose from "mongoose";
import User from "../Models/UserModel.js";
import Post, { getPostsPage } from "../Models/Postmodel.js";

export const updateProfileController = async (req, res) => {
  try {
    const name = req.body.name?.trim();
    const username = req.body.username?.trim().toLowerCase();
    const bio = req.body.bio?.trim();

    if (!name || !username) {
      return res.status(400).json({ success: false, message: "Name and username are required" });
    }
    if (name.length > 60) {
      return res.status(400).json({ success: false, message: "Name must be 60 characters or fewer" });
    }
    if (!/^[a-z0-9_]{3,30}$/.test(username)) {
      return res.status(400).json({ success: false, message: "Username must be 3–30 letters, numbers, or underscores" });
    }
    if (bio && bio.length > 160) {
      return res.status(400).json({ success: false, message: "Bio must be 160 characters or fewer" });
    }

    const existingUser = await User.findOne({ username, _id: { $ne: req.user._id } });
    if (existingUser) {
      return res.status(409).json({ success: false, message: "Username is already taken" });
    }

    req.user.name = name;
    req.user.username = username;
    req.user.bio = bio || "";
    await req.user.save();

    return res.status(200).json({ success: true, user: req.user });
  } catch (error) {
    console.error(`Profile update error: ${error.message}`);
    if (error.code === 11000) {
      return res.status(409).json({ success: false, message: "Username is already taken" });
    }
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};

export const getUserProfileController = async (req, res) => {
  try {
    const user = await User.findOne({
      username: req.params.username.toLowerCase(),
    }).select("name username bio followers following");
    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }
    const section = req.query.section;
    if (section !== undefined && section !== "posts" && section !== "likes") {
      return res.status(400).json({ success: false, message: "Invalid section" });
    }
    if ((section && req.query.cursor === undefined) || (!section && req.query.cursor !== undefined)) {
      return res.status(400).json({ success: false, message: "Invalid cursor" });
    }
    const userPosts = section === "likes" ? null : await getPostsPage({ author: user._id }, req.query.cursor);
    const likedPosts = section === "posts" ? null : await getPostsPage({ likes: user._id }, req.query.cursor);
    if ((section !== "likes" && !userPosts) || (section !== "posts" && !likedPosts)) {
      return res.status(400).json({ success: false, message: "Invalid cursor" });
    }
    const postCount = section ? undefined : await Post.countDocuments({ author: user._id });
    const likedPostCount = section ? undefined : await Post.countDocuments({ likes: user._id });
    return res.status(200).json({
      success: true,
      user,
      userPosts: userPosts?.posts,
      likedPosts: likedPosts?.posts,
      nextPostsCursor: userPosts?.nextCursor,
      nextLikesCursor: likedPosts?.nextCursor,
      postCount,
      likedPostCount,
    });
  } catch (error) {
    console.error(`Profile error: ${error.message}`);
    return res.status(500).json({
      success: false,
      message: "Internal server error",
    });
  }
};

const changeFollowController = async (req, res, follow) => {
  try {
    const currentUserId = req.user._id;
    const targetUserId = req.params.userId;
    const operation = follow ? "$addToSet" : "$pull";
    const action = follow ? "follow" : "unfollow";
    if (currentUserId.toString() === targetUserId) {
      return res.status(400).json({
        success: false,
        message: `You cannot ${action} yourself`,
      });
    }

    const targetFound = await mongoose.connection.transaction(async (session) => {
      const targetUser = await User.findByIdAndUpdate(
        targetUserId,
        { [operation]: { followers: currentUserId } },
        { session },
      );
      if (!targetUser) return false;

      const currentUser = await User.findByIdAndUpdate(
        currentUserId,
        { [operation]: { following: targetUserId } },
        { session },
      );
      if (!currentUser) throw new Error("Authenticated user no longer exists");
      return true;
    });
    if (!targetFound) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }
    return res.status(200).json({
      success: true,
      message: `User ${follow ? "followed" : "unfollowed"} successfully`,
    });
  } catch (error) {
    console.error(`${follow ? "Follow" : "Unfollow"} error: ${error.message}`);
    return res.status(500).json({
      success: false,
      message: "Internal server error",
    });
  }
};

export const followUserController = (req, res) => changeFollowController(req, res, true);
export const unfollowUserController = (req, res) => changeFollowController(req, res, false);

export const searchUsersController = async (req, res) => {
  try {
    if (req.query.query != null && typeof req.query.query !== "string") {
      return res.status(400).json({ success: false, message: "Invalid search query" });
    }
    const query = req.query.query?.trim();
    if (!query) {
      return res.status(200).json({
        success: true,
        users: [],
      });
    }
    if (query.length > 100) {
      return res.status(400).json({ success: false, message: "Search query is too long" });
    }
    const literalQuery = query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const users = await User.find({
      $or: [
        {
          name: {
            $regex: literalQuery,
            $options: "i",
          },
        },
        {
          username: {
            $regex: literalQuery,
            $options: "i",
          },
        },
      ],
    })
      .select("name username bio followers")
      .limit(20);
    return res.status(200).json({
      success: true,
      users,
    });
  } catch (error) {
    console.error(`Server error in searchUsersController: ${error.message}`);
    return res.status(500).json({
      success: false,
      message: "Internal server error",
    });
  }
};
