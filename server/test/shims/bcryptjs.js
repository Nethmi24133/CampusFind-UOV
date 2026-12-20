// Fast, NON-secure stand-in for bcryptjs (tests only).
const hash = (pw) => `h:${pw}`;
export default {
  hash: async (pw) => hash(pw),
  hashSync: (pw) => hash(pw),
  compare: async (pw, stored) => stored === hash(pw),
};
