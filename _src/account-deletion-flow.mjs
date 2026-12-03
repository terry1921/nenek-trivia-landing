function failure(code) {
  return Object.assign(new Error(code), { code });
}

// Keep Auth intact until the database server acknowledges leaderboard removal.
export function createAccountDeletion({ currentUser, reauthenticate, removeLeaderboard, removeAccount }) {
  let busy = false;
  return {
    async deleteAccount({ uid, confirmed }) {
      if (busy) throw failure('deletion/in-progress');
      if (confirmed !== true) throw failure('deletion/confirmation-required');
      const assertSameUser = () => {
        const user = currentUser();
        if (!uid || user?.uid !== uid) throw failure('deletion/account-changed');
        return user;
      };
      const user = assertSameUser();
      busy = true;
      let leaderboardDeleted = false;
      try {
        await reauthenticate(user);
        assertSameUser();
        await removeLeaderboard(uid);
        leaderboardDeleted = true;
        assertSameUser();
        await removeAccount(user);
      } catch (cause) {
        throw Object.assign(new Error('Account deletion did not complete', { cause }), {
          code: cause.code,
          leaderboardDeleted,
        });
      } finally {
        busy = false;
      }
    },
  };
}
