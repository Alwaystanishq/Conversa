import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { isAxiosError } from "axios";
import api from "../api/client";
import useAuthStore from "../store/authStore";
import type { Person, Post } from "../types";
import Icon from "../components/Icon";
import PostCard from "../components/PostCard";

export default function Profile() {
  const { username } = useParams();
  const currentUser = useAuthStore((state) => state.user);
  const profileUsername = username || currentUser?.username;
  const [data, setData] = useState<{ profile: Person; posts: Post[]; likedPosts: Post[]; postCount: number; likedPostCount: number; nextPostsCursor: string | null; nextLikesCursor: string | null } | null>(null);
  const [loadedUsername, setLoadedUsername] = useState<string>();
  const [error, setError] = useState("");
  const [tab, setTab] = useState("posts");
  const [isFollowing, setIsFollowing] = useState(false);
  const [followError, setFollowError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [isEditing, setIsEditing] = useState(false);
  const [name, setName] = useState("");
  const [editedUsername, setEditedUsername] = useState("");
  const [bio, setBio] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [editError, setEditError] = useState("");
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [loadMoreError, setLoadMoreError] = useState("");
  const setUser = useAuthStore((state) => state.setUser);

  function updateLikes(id: string, likes: string[]) {
    setData((data) => data && ({
      ...data,
      posts: data.posts.map((post) => post._id === id ? { ...post, likes } : post),
      likedPosts: data.likedPosts.map((post) => post._id === id ? { ...post, likes } : post),
    }));
  }

  function removePost(id: string) {
    setData((data) => data && ({
      ...data,
      posts: data.posts.filter((post) => post._id !== id),
      likedPosts: data.likedPosts.filter((post) => post._id !== id),
      postCount: data.postCount - Number([...data.posts, ...data.likedPosts].some((post) => post._id === id && post.author?._id === data.profile._id)),
      likedPostCount: data.likedPostCount - Number(data.likedPosts.some((post) => post._id === id)),
    }));
  }

  useEffect(() => {
    const controller = new AbortController();
    api.get(`/users/${profileUsername}`, { signal: controller.signal }).then((response) => {
      setData({ profile: response.data.user, posts: response.data.userPosts || [], likedPosts: response.data.likedPosts || [], postCount: response.data.postCount, likedPostCount: response.data.likedPostCount, nextPostsCursor: response.data.nextPostsCursor, nextLikesCursor: response.data.nextLikesCursor });
      setError("");
      setFollowError("");
      setLoadMoreError("");
      setTab("posts");
      setIsEditing(false);
    }).catch((error) => {
      if (!controller.signal.aborted) {
        setData(null);
        setError(isAxiosError(error) && error.response?.status === 404 ? "This person couldn't be found." : "This profile couldn't load. Please try again.");
      }
    }).finally(() => {
      if (!controller.signal.aborted) setLoadedUsername(profileUsername);
    });
    return () => controller.abort();
  }, [profileUsername, attempt]);

  async function loadMore() {
    if (!data || isLoadingMore) return;
    const section = tab === "posts" ? "posts" : "likes";
    const cursor = section === "posts" ? data.nextPostsCursor : data.nextLikesCursor;
    if (!cursor) return;
    setIsLoadingMore(true);
    setLoadMoreError("");
    try {
      const response = await api.get(`/users/${profileUsername}`, { params: { section, cursor } });
      setData((current) => current && current.profile.username === profileUsername ? {
        ...current,
        posts: section === "posts" ? [...current.posts, ...response.data.userPosts] : current.posts,
        likedPosts: section === "likes" ? [...current.likedPosts, ...response.data.likedPosts] : current.likedPosts,
        nextPostsCursor: section === "posts" ? response.data.nextPostsCursor : current.nextPostsCursor,
        nextLikesCursor: section === "likes" ? response.data.nextLikesCursor : current.nextLikesCursor,
      } : current);
    } catch {
      setLoadMoreError("More posts couldn't load. Please try again.");
    } finally {
      setIsLoadingMore(false);
    }
  }

  async function toggleFollow() {
    if (!data || !currentUser || isFollowing) return;
    const following = data.profile.followers?.includes(currentUser._id);
    setIsFollowing(true);
    setFollowError("");
    try {
      await api.put(`/users/${data.profile._id}/${following ? "unfollow" : "follow"}`);
      setData((current) => current && ({ ...current, profile: { ...current.profile, followers: following ? current.profile.followers?.filter((id) => id !== currentUser._id) : [...(current.profile.followers || []), currentUser._id] } }));
    } catch {
      setFollowError("Couldn't update your follow. Please try again.");
    } finally {
      setIsFollowing(false);
    }
  }

  function beginEditing() {
    if (!data) return;
    setName(data.profile.name);
    setEditedUsername(data.profile.username);
    setBio(data.profile.bio || "");
    setEditError("");
    setIsEditing(true);
  }

  async function saveProfile(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSaving) return;
    setIsSaving(true);
    setEditError("");
    try {
      const response = await api.put("/users/me", { name, username: editedUsername, bio });
      setUser(response.data.user);
      setData((current) => current && { ...current, profile: { ...current.profile, ...response.data.user } });
      setIsEditing(false);
    } catch (error) {
      setEditError(isAxiosError(error) && error.response?.data?.message || "Your profile couldn't be saved. Please try again.");
    } finally {
      setIsSaving(false);
    }
  }

  if (loadedUsername !== profileUsername) return <div className="feed-loading" role="status"><span className="spinner" />Loading profile…</div>;
  if (!data) return <div className="empty-state"><Icon name="user" size={32} /><h1>Profile unavailable</h1><p role="alert">{error}</p><div className="empty-actions"><button type="button" className="button button-secondary" onClick={() => { setLoadedUsername(undefined); setAttempt(attempt + 1); }}>Try again</button><Link className="text-link" to="/search">Discover people</Link></div></div>;

  const { profile, posts, likedPosts, postCount, likedPostCount } = data;
  const ownProfile = currentUser?._id === profile._id;
  const following = profile.followers?.includes(currentUser?._id || "");
  const visiblePosts = tab === "posts" ? posts : likedPosts;
  const nextCursor = tab === "posts" ? data.nextPostsCursor : data.nextLikesCursor;

  return (
    <>
      <header className="page-header"><div><h1>{ownProfile ? "Your profile" : "Profile"}</h1><p>{ownProfile ? "Your posts and connections." : `Posts and updates from @${profile.username}.`}</p></div></header>
      <section className="profile-card" aria-label="Profile">
        <div className="profile-body">
          <div className="profile-top">
            <span className="avatar profile-avatar">{profile.name?.charAt(0).toUpperCase()}</span>
            <div className="profile-identity"><h2>{profile.name}</h2><p className="profile-handle">@{profile.username}</p></div>
            {ownProfile ? <button type="button" onClick={beginEditing} className="button button-secondary">Edit profile</button> : <button onClick={toggleFollow} disabled={isFollowing} className={`button ${following ? "button-secondary" : "button-primary"}`} aria-pressed={Boolean(following)}>{isFollowing ? "Updating…" : following ? "Following" : "Follow"}{following && <Icon name="check" size={16} />}</button>}
          </div>
          {isEditing ? <form className="profile-edit-form" onSubmit={saveProfile} aria-busy={isSaving}>
            <label>Name<input value={name} onChange={(event) => setName(event.target.value)} maxLength={60} required /></label>
            <label>Username<input value={editedUsername} onChange={(event) => setEditedUsername(event.target.value)} minLength={3} maxLength={30} required /></label>
            <label>Bio<textarea value={bio} onChange={(event) => setBio(event.target.value)} maxLength={160} rows={3} /></label>
            {editError && <p className="error-message" role="alert">{editError}</p>}
            <div className="profile-edit-actions"><button type="button" className="button button-secondary" onClick={() => setIsEditing(false)}>Cancel</button><button type="submit" className="button button-primary" disabled={isSaving}>{isSaving ? "Saving…" : "Save profile"}</button></div>
          </form> : profile.bio && <p className="profile-bio">{profile.bio}</p>}
          {followError && <p className="error-message" role="alert">{followError}</p>}
          <dl className="profile-stats"><div><dt>Posts</dt><dd>{postCount}</dd></div><div><dt>Followers</dt><dd>{profile.followers?.length || 0}</dd></div><div><dt>Following</dt><dd>{profile.following?.length || 0}</dd></div></dl>
        </div>
      </section>
      <div className="profile-tabs" role="group" aria-label="Profile post filter"><button onClick={() => setTab("posts")} aria-pressed={tab === "posts"}>Posts <span>{postCount}</span></button><button onClick={() => setTab("likes")} aria-pressed={tab === "likes"}><Icon name="heart" size={16} />Liked posts <span>{likedPostCount}</span></button></div>
      {visiblePosts.length === 0 ? <div className="empty-state"><span className="empty-icon"><Icon name={tab === "posts" ? "chat" : "heart"} size={28} /></span><h2>{tab === "posts" ? "No posts yet" : "No liked posts"}</h2><p>{tab === "posts" ? "Posts will appear here once they’re published." : "Liked posts will appear here."}</p>{ownProfile && tab === "posts" && <Link to="/create" className="button button-primary">Write your first post</Link>}</div> : <div className="post-list">{visiblePosts.map((post) => <PostCard key={post._id} post={post} onLike={updateLikes} onDelete={ownProfile ? removePost : undefined} />)}</div>}
      {loadMoreError && <p className="error-message" role="alert">{loadMoreError}</p>}
      {nextCursor && <div className="feed-end"><button type="button" className="button button-secondary" onClick={loadMore} disabled={isLoadingMore}>{isLoadingMore ? "Loading…" : "Load more posts"}</button></div>}
    </>
  );
}
