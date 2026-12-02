"use strict";

// Windows reports EISDIR for fs.readlink() on regular files stored on some
// exFAT volumes. Node/webpack expect the standard EINVAL result instead.
// Normalize only that one platform-specific mismatch and leave real errors
// untouched. This file is loaded with `node --require` before Next.js.
if (process.platform === "win32") {
  const fs = require("node:fs");

  function normalize(error) {
    if (error?.code === "EISDIR" && error?.syscall === "readlink") {
      error.code = "EINVAL";
    }
    return error;
  }

  const originalReadlink = fs.readlink.bind(fs);
  fs.readlink = function readlink(path, options, callback) {
    const hasOptions = typeof options !== "function";
    const done = hasOptions ? callback : options;
    const wrapped = (error, value) => done(normalize(error), value);
    return hasOptions
      ? originalReadlink(path, options, wrapped)
      : originalReadlink(path, wrapped);
  };

  const originalReadlinkSync = fs.readlinkSync.bind(fs);
  fs.readlinkSync = function readlinkSync(...args) {
    try {
      return originalReadlinkSync(...args);
    } catch (error) {
      throw normalize(error);
    }
  };

  const originalPromiseReadlink = fs.promises.readlink.bind(fs.promises);
  fs.promises.readlink = async function readlink(...args) {
    try {
      return await originalPromiseReadlink(...args);
    } catch (error) {
      throw normalize(error);
    }
  };
}
