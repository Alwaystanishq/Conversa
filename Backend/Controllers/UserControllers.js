import User from "../Models/UserModel.js";
import Post from "../Models/Postmodel.js";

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
    const userPosts = await Post.find({
      author: user._id,
    })
      .populate("author", "name username bio")
      .sort({ createdAt: -1 });
    const likedPosts = await Post.find({
      likes: user._id,
    })
      .populate("author", "name username bio")
      .sort({ createdAt: -1 });
    return res.status(200).json({
      success: true,
      user,
      userPosts,
      likedPosts,
    });
  } catch (error) {
    console.error(`Profile error: ${error.message}`);
    return res.status(500).json({
      success: false,
      message: "Internal server error",
    });
  }
};

export const followUserController = async (req, res) => {
  try {
    const currentUserId = req.user._id;
    const targetUserId = req.params.userId;
    if (currentUserId.toString() === targetUserId) {
      return res.status(400).json({
        success: false,
        message: "You cannot follow yourself",
      });
    }
    const targetUser = await User.findById(targetUserId);
    if (!targetUser) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }
    await User.findByIdAndUpdate(targetUserId, {
      $addToSet: { followers: currentUserId },
    });
    await User.findByIdAndUpdate(currentUserId, {
      $addToSet: { following: targetUserId },
    });
    return res.status(200).json({
      success: true,
      message: "User followed successfully",
    });
  } catch (error) {
    console.error(`Follow error: ${error.message}`);
    return res.status(500).json({
      success: false,
      message: "Internal server error",
    });
  }
};

export const unfollowUserController = async (req, res) => {
  try {
    const currentUserId = req.user._id;
    const targetUserId = req.params.userId;
    if (currentUserId.toString() === targetUserId) {
      return res.status(400).json({
        success: false,
        message: "You cannot unfollow yourself",
      });
    }
    const targetUser = await User.findById(targetUserId);
    if (!targetUser) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }
    await User.findByIdAndUpdate(targetUserId, {
      $pull: {
        followers: currentUserId,
      },
    });
    await User.findByIdAndUpdate(currentUserId, {
      $pull: {
        following: targetUserId,
      },
    });
    return res.status(200).json({
      success: true,
      message: "User unfollowed successfully",
    });
  } catch (error) {
    console.error(`Unfollow error: ${error.message}`);
    return res.status(500).json({
      success: false,
      message: "Internal server error",
    });
  }
};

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
