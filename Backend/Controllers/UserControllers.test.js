import assert from "node:assert/strict";
import { test, mock } from "node:test";
import User from "../Models/UserModel.js";
import Post from "../Models/Postmodel.js";
import { getUserProfileController } from "./UserControllers.js";

test("public profiles include display fields but no account details", async () => {
  const account = {
    _id: "user-id",
    name: "Alex",
    username: "alex",
    bio: "Hello",
    followers: [],
    following: [],
    email: "alex@example.com",
    password: "hashed-password",
  };
  mock.method(User, "findOne", () => ({
    select(fields) {
      return Promise.resolve(Object.fromEntries(
        fields.split(" ").filter((field) => field in account).map((field) => [field, account[field]]).concat([["_id", account._id]]),
      ));
    },
  }));
  mock.method(Post, "find", () => ({ populate() { return this; }, sort() { return Promise.resolve([]); } }));

  let response;
  const res = {
    status(code) { assert.equal(code, 200); return this; },
    json(body) { response = body; return this; },
  };
  try {
    await getUserProfileController({ params: { username: "Alex" } }, res);
    assert.deepEqual(response.user, {
      _id: "user-id",
      name: "Alex",
      username: "alex",
      bio: "Hello",
      followers: [],
      following: [],
    });
  } finally {
    mock.restoreAll();
  }
});
