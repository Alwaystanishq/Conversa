import { useCallback, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router, useFocusEffect } from "expo-router";
import api from "../../api/client";
import { colors, radius, sheetShadow, spacing, typography } from "../../constants/theme";
import useAuthStore from "../../store/authStore";
import LikeButton from "../../components/LikeButton";
import DeletePostButton from "../../components/DeletePostButton";

export default function Profile() {
  const currentUser = useAuthStore((state) => state.user);
  const logout = useAuthStore((state) => state.logout);
  const setUser = useAuthStore((state) => state.setUser);

  const [profile, setProfile] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [bio, setBio] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [loadMoreError, setLoadMoreError] = useState("");
  const requestVersion = useRef(0);

  const getProfile = useCallback(async () => {
    const version = ++requestVersion.current;
    setIsLoadingMore(false);
    if (!currentUser?.username) {
      setIsLoading(false);
      return;
    }

    try {
      const response = await api.get(`/users/${currentUser.username}`);
      if (version === requestVersion.current) {
        setProfile({ ...response.data.user, posts: response.data.userPosts, likedPosts: response.data.likedPosts, postCount: response.data.postCount, nextPostsCursor: response.data.nextPostsCursor, nextLikesCursor: response.data.nextLikesCursor });
        setLoadMoreError("");
      }
    } catch (error: any) {
      console.log(
        "Profile error:",
        error.response?.data?.message || error.message,
      );
    } finally {
      if (version === requestVersion.current) {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    }
  }, [currentUser?.username]);

  useFocusEffect(useCallback(() => {
    getProfile();
    return () => { requestVersion.current++; };
  }, [getProfile]));

  const handleRefresh = useCallback(() => {
    setIsRefreshing(true);
    getProfile();
  }, [getProfile]);

  const loadMore = async (section: "posts" | "likes") => {
    const cursor = section === "posts" ? profile?.nextPostsCursor : profile?.nextLikesCursor;
    if (!cursor || isLoadingMore || !currentUser?.username) return;
    setIsLoadingMore(true);
    setLoadMoreError("");
    const version = requestVersion.current;
    try {
      const response = await api.get(`/users/${currentUser.username}`, { params: { section, cursor } });
      if (version === requestVersion.current) setProfile((current: any) => current && ({
        ...current,
        posts: section === "posts" ? [...current.posts, ...response.data.userPosts] : current.posts,
        likedPosts: section === "likes" ? [...current.likedPosts, ...response.data.likedPosts] : current.likedPosts,
        nextPostsCursor: section === "posts" ? response.data.nextPostsCursor : current.nextPostsCursor,
        nextLikesCursor: section === "likes" ? response.data.nextLikesCursor : current.nextLikesCursor,
      }));
    } catch {
      if (version === requestVersion.current) setLoadMoreError("More posts couldn't load. Please try again.");
    } finally {
      if (version === requestVersion.current) setIsLoadingMore(false);
    }
  };

  function updateLikes(id: string, likes: string[]) {
    setProfile((profile: any) => {
      if (!profile) return profile;
      const updatePost = (post: any) => post._id === id ? { ...post, likes } : post;
      const posts = (profile.posts || []).map(updatePost);
      const post = posts.find((post: any) => post._id === id) || profile.likedPosts?.find((post: any) => post._id === id);
      const likedPosts = (profile.likedPosts || []).filter((post: any) => post._id !== id);
      if (post && currentUser && likes.includes(currentUser._id)) {
        likedPosts.push({ ...post, likes });
        likedPosts.sort((a: any, b: any) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      }
      return { ...profile, posts, likedPosts };
    });
  }

  function removePost(id: string) {
    setProfile((profile: any) => profile && ({
      ...profile,
      posts: profile.posts.filter((post: any) => post._id !== id),
      likedPosts: profile.likedPosts.filter((post: any) => post._id !== id),
      postCount: profile.postCount - Number([...profile.posts, ...profile.likedPosts].some((post: any) => post._id === id && post.author?._id === profile._id)),
    }));
  }

  const handleLogout = () => {
    Alert.alert("Log out", "Are you sure you want to log out?", [
      {
        text: "Cancel",
        style: "cancel",
      },
      {
        text: "Log out",
        style: "destructive",
        onPress: async () => {
          await logout();
          router.replace("/");
        },
      },
    ]);
  };

  const beginEditing = () => {
    const user = profile || currentUser;
    if (!user) return;
    setName(user.name || "");
    setUsername(user.username || "");
    setBio(user.bio || "");
    setIsEditing(true);
  };

  const saveProfile = async () => {
    if (isSaving) return;
    setIsSaving(true);
    try {
      const response = await api.put("/users/me", { name, username, bio });
      setUser(response.data.user);
      setProfile((current: any) => current && { ...current, ...response.data.user });
      setIsEditing(false);
    } catch (error: any) {
      Alert.alert("Couldn't save profile", error.response?.data?.message || "Please try again.");
    } finally {
      setIsSaving(false);
    }
  };

  if (isLoading) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={colors.accent} />
        </View>
      </SafeAreaView>
    );
  }

  const user = profile || currentUser;
  const posts = profile?.posts || [];
  const likedPosts = profile?.likedPosts || [];

  return (
    <SafeAreaView style={styles.safeArea}>
      <FlatList
        data={posts}
        keyExtractor={(post) => post._id}
        renderItem={({ item }) => (
          <View style={styles.postCard}>
            <Text style={styles.postContent}>{item.content}</Text>

            <LikeButton postId={item._id} likes={item.likes} onChange={(likes) => updateLikes(item._id, likes)} />
            <DeletePostButton postId={item._id} onDelete={removePost} />
          </View>
        )}
        ListHeaderComponent={
          <View>
            <View style={styles.topRow}>
              <Text style={styles.title}>Profile</Text>

              <Pressable style={styles.logoutButton} onPress={handleLogout}>
                <Text style={styles.logoutText}>Log out</Text>
              </Pressable>
            </View>

            <View style={styles.profileCard}>
              <View style={styles.avatar}>
                <Text style={styles.avatarText}>
                  {user?.name?.charAt(0)?.toUpperCase() || "U"}
                </Text>
              </View>

              <Text style={styles.name}>{user?.name}</Text>
              <Text style={styles.username}>@{user?.username}</Text>

              {isEditing ? <View style={styles.editForm}>
                <Text style={styles.inputLabel}>Name</Text>
                <TextInput style={styles.input} value={name} onChangeText={setName} maxLength={60} autoCapitalize="words" />
                <Text style={styles.inputLabel}>Username</Text>
                <TextInput style={styles.input} value={username} onChangeText={setUsername} maxLength={30} autoCapitalize="none" autoCorrect={false} />
                <Text style={styles.inputLabel}>Bio</Text>
                <TextInput style={[styles.input, styles.bioInput]} value={bio} onChangeText={setBio} maxLength={160} multiline textAlignVertical="top" />
                <View style={styles.editActions}>
                  <Pressable style={styles.cancelButton} onPress={() => setIsEditing(false)} disabled={isSaving}><Text style={styles.cancelText}>Cancel</Text></Pressable>
                  <Pressable style={styles.saveButton} onPress={saveProfile} disabled={isSaving}><Text style={styles.saveText}>{isSaving ? "Saving…" : "Save profile"}</Text></Pressable>
                </View>
              </View> : <>
                {user?.bio ? <Text style={styles.bio}>{user.bio}</Text> : null}
                <Pressable style={styles.editButton} onPress={beginEditing}><Text style={styles.editText}>Edit profile</Text></Pressable>
              </>}

              <View style={styles.statsRow}>
                <View style={styles.stat}>
                  <Text style={styles.statNumber}>
                    {user?.followers?.length || 0}
                  </Text>
                  <Text style={styles.statLabel}>Followers</Text>
                </View>

                <View style={styles.stat}>
                  <Text style={styles.statNumber}>
                    {user?.following?.length || 0}
                  </Text>
                  <Text style={styles.statLabel}>Following</Text>
                </View>

                <View style={styles.stat}>
                  <Text style={styles.statNumber}>{profile?.postCount || 0}</Text>
                  <Text style={styles.statLabel}>Posts</Text>
                </View>
              </View>
            </View>

            <Text style={styles.sectionTitle}>Posts</Text>
          </View>
        }
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Text style={styles.emptyTitle}>No posts yet</Text>
            <Text style={styles.emptyText}>Your posts will appear here.</Text>
          </View>
        }
        ListFooterComponent={
          <View>
            {profile?.nextPostsCursor ? <Pressable style={styles.editButton} onPress={() => loadMore("posts")} disabled={isLoadingMore} accessibilityRole="button"><Text style={styles.emptyText}>{isLoadingMore ? "Loading…" : "Load more posts"}</Text></Pressable> : null}
            {likedPosts.length > 0 ? (
            <View style={styles.likedSection}>
              <Text style={styles.sectionTitle}>Liked posts</Text>

              {likedPosts.map((post: any) => (
                <View key={post._id} style={styles.postCard}>
                  <Text style={styles.postContent}>{post.content}</Text>

                  <Text style={styles.postLikes}>
                    @{post.author?.username || "user"}
                  </Text>
                  <LikeButton postId={post._id} likes={post.likes} onChange={(likes) => updateLikes(post._id, likes)} />
                  {post.author?._id === currentUser?._id ? <DeletePostButton postId={post._id} onDelete={removePost} /> : null}
                </View>
              ))}
            </View>
            ) : null}
            {profile?.nextLikesCursor ? <Pressable style={styles.editButton} onPress={() => loadMore("likes")} disabled={isLoadingMore} accessibilityRole="button"><Text style={styles.emptyText}>{isLoadingMore ? "Loading…" : "Load more liked posts"}</Text></Pressable> : null}
            {loadMoreError ? <Text style={styles.emptyText}>{loadMoreError}</Text> : null}
          </View>
        }
        contentContainerStyle={styles.listContent}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={handleRefresh}
            tintColor={colors.accent}
          />
        }
        showsVerticalScrollIndicator={false}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
  },

  loadingContainer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },

  listContent: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    paddingBottom: 100,
    flexGrow: 1,
  },

  topRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },

  title: {
    fontFamily: typography.display,
    fontSize: 40,
    fontWeight: "900",
    letterSpacing: 0.8,
    textTransform: "uppercase",
    color: colors.text,
  },

  logoutButton: {
    ...sheetShadow,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    backgroundColor: colors.copy,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },

  logoutText: {
    fontSize: 13,
    fontWeight: "700",
    fontFamily: typography.body,
    color: colors.toner,
  },

  profileCard: {
    ...sheetShadow,
    marginTop: spacing.xl,
    alignItems: "flex-start",
    backgroundColor: colors.copy,
    padding: spacing.lg,
  },

  avatar: {
    width: 78,
    height: 78,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 39,
    borderWidth: 1,
    borderColor: colors.toner,
    backgroundColor: colors.primary,
  },

  avatarText: {
    fontSize: 28,
    fontWeight: "800",
    color: colors.toner,
  },

  name: {
    marginTop: spacing.md,
    fontSize: 20,
    fontWeight: "800",
    fontFamily: typography.body,
    color: colors.toner,
  },

  username: {
    marginTop: 4,
    fontSize: 14,
    fontFamily: typography.body,
    color: colors.tonerMuted,
  },

  bio: {
    marginTop: spacing.md,
    fontSize: 14,
    lineHeight: 20,
    fontFamily: typography.body,
    color: colors.tonerMuted,
  },

  editButton: {
    marginTop: spacing.lg,
    borderWidth: 1,
    borderColor: colors.toner,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },

  editText: {
    fontFamily: typography.body,
    fontWeight: "700",
    color: colors.toner,
  },

  editForm: {
    width: "100%",
    marginTop: spacing.lg,
    gap: spacing.sm,
  },

  inputLabel: {
    marginTop: spacing.sm,
    fontFamily: typography.body,
    fontWeight: "700",
    color: colors.toner,
  },

  input: {
    borderWidth: 1,
    borderColor: colors.toner,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    fontFamily: typography.body,
    color: colors.toner,
  },

  bioInput: {
    minHeight: 84,
  },

  editActions: {
    flexDirection: "row",
    gap: spacing.sm,
    marginTop: spacing.md,
  },

  cancelButton: {
    borderWidth: 1,
    borderColor: colors.toner,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },

  cancelText: {
    fontFamily: typography.body,
    fontWeight: "700",
    color: colors.toner,
  },

  saveButton: {
    backgroundColor: colors.toner,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },

  saveText: {
    fontFamily: typography.body,
    fontWeight: "700",
    color: colors.copy,
  },

  statsRow: {
    width: "100%",
    flexDirection: "row",
    justifyContent: "flex-start",
    gap: spacing.xxl,
    marginTop: spacing.xl,
    borderTopWidth: 1,
    borderTopColor: colors.tonerMuted,
    paddingTop: spacing.lg,
  },

  stat: {
    alignItems: "flex-start",
  },

  statNumber: {
    fontWeight: "800",
    fontFamily: typography.display,
    fontSize: 23,
    color: colors.toner,
  },

  statLabel: {
    marginTop: 3,
    fontSize: 12,
    fontFamily: typography.body,
    color: colors.tonerMuted,
  },

  sectionTitle: {
    marginTop: spacing.xl,
    marginBottom: spacing.md,
    fontFamily: typography.display,
    fontSize: 25,
    fontWeight: "900",
    letterSpacing: 0.5,
    textTransform: "uppercase",
    color: colors.text,
  },

  postCard: {
    ...sheetShadow,
    backgroundColor: colors.copy,
    marginBottom: spacing.lg,
    padding: spacing.lg,
  },

  postContent: {
    fontSize: 16,
    lineHeight: 23,
    fontFamily: typography.body,
    color: colors.toner,
  },

  postLikes: {
    marginTop: spacing.md,
    fontSize: 13,
    fontFamily: typography.body,
    color: colors.tonerMuted,
  },

  emptyContainer: {
    ...sheetShadow,
    alignItems: "center",
    backgroundColor: colors.copy,
    padding: spacing.xl,
  },

  emptyTitle: {
    fontFamily: typography.display,
    fontSize: 24,
    fontWeight: "700",
    letterSpacing: 0.5,
    textTransform: "uppercase",
    color: colors.toner,
  },

  emptyText: {
    marginTop: spacing.sm,
    fontSize: 14,
    fontFamily: typography.body,
    color: colors.tonerMuted,
  },

  likedSection: {
    marginTop: spacing.lg,
  },
});
