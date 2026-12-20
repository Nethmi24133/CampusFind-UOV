// Collects "sent" e-mails in memory so tests can read the reset code.
export const mailbox = (globalThis.__mailbox ||= []);
export default {
  createTransport: () => ({
    sendMail: async (message) => {
      if (globalThis.__mailFails) throw new Error('SMTP down');
      mailbox.push(message);
    },
  }),
};
