import { useState } from "react";
import { Alert, Pressable, StyleSheet, Text } from "react-native";
import api from "../api/client";
import { colors, typography } from "../constants/theme";

export default function DeletePostButton({ postId, onDelete }: { postId: string; onDelete: (id: string) => void }) {
  const [isDeleting, setIsDeleting] = useState(false);

  function confirmDelete() {
    Alert.alert("Delete post?", "This can't be undone.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: async () => {
          setIsDeleting(true);
          try {
            await api.delete(`/posts/${postId}`);
            onDelete(postId);
          } catch (error: any) {
            Alert.alert("Couldn't delete post", error.response?.data?.message || "Please try again.");
          } finally {
            setIsDeleting(false);
          }
        },
      },
    ]);
  }

  return <Pressable onPress={confirmDelete} disabled={isDeleting} accessibilityRole="button" accessibilityLabel="Delete post" style={styles.button}><Text style={styles.text}>{isDeleting ? "Deleting…" : "Delete"}</Text></Pressable>;
}

const styles = StyleSheet.create({
  button: { minHeight: 44, justifyContent: "center", paddingHorizontal: 10 },
  text: { color: colors.error, fontFamily: typography.body, fontSize: 13, fontWeight: "700" },
});
