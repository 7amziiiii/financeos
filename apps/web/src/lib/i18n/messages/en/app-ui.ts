// Application UI copy (teams, settings, auth, integrations, capture, and shared components).
export const appUi = {
  accountForm: {
    institutionPlaceholder: "City Bank"
  },
  blocks: {
    confidence: "{percent}% confidence",
    status: {
      posted: "posted",
      draft: "draft",
      pending: "pending",
      void: "void",
      active: "active",
      paid: "paid",
      overdue: "overdue",
      partiallyPaid: "partially paid",
      cancelled: "cancelled",
      failed: "failed",
      succeeded: "succeeded",
      partial: "partial",
      running: "running",
      connected: "connected",
      error: "error",
      needsAttention: "needs attention",
      disconnected: "disconnected",
      syncing: "syncing",
      trial: "trial",
      renewalDue: "renewal due",
      expired: "expired",
      paused: "paused",
      scheduled: "scheduled"
    }
  },
  errors: {
    page: {
      title: "This page could not load",
      body: "Something went wrong while reading your data.",
      recordsSafe: "Your records are safe.",
      retry: "Try again",
      reference: "Reference {reference}"
    },
    notFound: {
      title: "Nothing here",
      body: "This page does not exist, or the record belongs to another workspace.",
      back: "Back to overview"
    },
    global: {
      title: "Something went wrong · FinanceOS",
      heading: "FinanceOS could not load",
      body: "Something went wrong on our side. Your records are safe, and the error has been reported.",
      retry: "Try again"
    }
  },
  settingsNav: {
    label: "Settings",
    groups: {
      account: "Account",
      workspace: "Workspace",
      aiIntegrations: "AI & integrations"
    }
  },
  teams: {
    roles: {
      owner: "Owner",
      admin: "Admin",
      member: "Member",
      viewer: "Viewer"
    },
    roleDescriptions: {
      owner: "Owns the workspace: billing, deleting it and handing it over.",
      admin: "Manages settings, people and every record.",
      member: "Adds and edits records.",
      viewer: "Sees everything, changes nothing."
    },
    expires: {
      today: "today",
      tomorrow: "tomorrow",
      inDays: "in {count} days"
    },
    toast: {
      upgradeDescription: "Upgrade your plan to add more.",
      seePlans: "See plans",
      generic: "Something went wrong. Try again.",
      copyFailed: "Copy failed: select the link and copy it by hand",
      linkCopied: "Link copied"
    },
    planLimit: {
      title: "Your plan is full",
      seePlans: "See plans and upgrade"
    },
    members: {
      title: "Members",
      description: "Admins manage settings and people, members add and edit records, viewers can look but not change anything.",
      inviteLabel: "Invite by email",
      roleAria: "Role",
      sendInvite: "Send invite",
      sentToast: "Invitation sent to {email}",
      readyToast: "Invitation ready for {email}",
      roleHint: "{role}: {description} The link works once, for {days} days, and only for someone signed in with this address after verifying it.",
      adminNote: " Only the owner can add admins.",
      pendingTitle: "Pending invitations",
      pendingEmpty: "Nobody is waiting to join {workspace}. Invite an accountant, a co-founder or a family member above; their invitation shows here until they accept.",
      issuedEmailedTitle: "We emailed an invitation to {email}",
      issuedReadyTitle: "Invitation for {email} is ready",
      issuedEmailedBody: "You can also send them this link yourself. It works once, only for them.",
      issuedManualBody: "Email isn't set up here, so copy the link and send it to them yourself. It works once, only for them.",
      linkLabel: "Invitation link",
      copy: "Copy",
      dismiss: "Dismiss",
      you: " (you)",
      joined: " · joined {time}",
      notVerified: " · email not verified",
      roleOf: "Role of {name}",
      removeAria: "Remove {name}",
      removeTitle: "Remove from workspace",
      roleChanged: "Role changed: {name} is now {role}.",
      removeDialogTitle: "Remove {name}?",
      removeDialogBody: "They lose access to {workspace} right away. Records they added stay in the books. You can invite them again later.",
      cancel: "Cancel",
      remove: "Remove",
      removedToast: "{name} was removed from {workspace}",
      expiredNote: "Expired · resend to give them a new link",
      expiresOn: "Expires {when}",
      invitedBy: " · invited by {name}",
      expiredBadge: "Expired",
      actionsFor: "Actions for {email}",
      resendEmail: "Resend email",
      copyNewLink: "Copy a new link",
      withdraw: "Withdraw invitation",
      withdrawnToast: "Invitation for {email} withdrawn",
      resentToast: "Sent a new invitation to {email}",
      newLinkManual: "New link ready: email isn't set up, copy it below",
      newLinkCopied: "New link copied. The earlier link no longer works."
    },
    danger: {
      title: "Danger zone",
      ownerHint: "Hand this workspace to someone else, or delete it for good.",
      memberHint: "Stop being part of this workspace.",
      transferTitle: "Transfer ownership",
      transferBody: "Make another member the owner. Their plan covers the workspace from then on, and you stay as an admin.",
      transfer: "Transfer",
      deleteTitle: "Delete workspace",
      deleteOnlyOne: "This is your only workspace, so it can't be deleted. Create another one first, or delete your account instead.",
      deleteBody: "Deletes {workspace} with every account, transaction, file and report in it, for everyone. This can't be undone.",
      delete: "Delete",
      leaveTitle: "Leave workspace",
      leaveOnlyOne: "This is your only workspace, so you can't leave it. Create another one first.",
      leaveBody: "You lose access to {workspace}. Records you added stay. An owner or admin can invite you back.",
      leave: "Leave",
      leaveDialogTitle: "Leave {workspace}?",
      leaveDialogBody: "You lose access right away. To come back, an owner or admin has to invite you again.",
      leaveConfirm: "Leave workspace",
      leftToast: "You left {workspace}",
      transferDialogBody: "The new owner can manage the plan, members and delete the workspace. You stay as an admin; only they can hand it back.",
      newOwner: "New owner",
      chooseMember: "Choose a member",
      noEligible: "Nobody here can own the workspace yet: the new owner must have verified their email address.",
      noOthers: "You're the only member. Invite the person who should own it first; once they've joined, you can hand it over.",
      unverifiedOne: "One member isn't listed because they haven't verified their email address yet.",
      unverifiedMany: "{count} members aren't listed because they haven't verified their email address yet.",
      transferredToast: "{name} now owns {workspace}. You're an admin.",
      transferLimit: "{name}'s plan has no room for another workspace. {message}",
      transferConfirm: "Transfer ownership",
      cancel: "Cancel",
      deleteDialogTitle: "Delete {workspace}?",
      deleteDialogBody: "Every account, transaction, attachment, budget and report in this workspace is deleted for all its members. This can't be undone. Export anything you want to keep first.",
      typePrefix: "Type",
      typeSuffix: "to confirm",
      deletedToast: "{workspace} was deleted",
      deleteConfirm: "Delete workspace"
    },
    invite: {
      withdrawnTitle: "This invitation was withdrawn",
      withdrawnBody: "{inviter} withdrew the invitation to {workspace}, or sent a newer one. Ask them for a new link if you still need access.",
      joinedTitle: "You're in {workspace}",
      acceptedBody: "This invitation has been accepted.",
      usedTitle: "This invitation has already been used",
      usedBody: "Each link works once. Ask {inviter} for a new one if you still need access to {workspace}.",
      expiredTitle: "This invitation has expired",
      expiredBody: "Invitation links last 7 days. Ask {inviter} to send you a new one for {workspace}.",
      alreadyMember: "You're already a member of {workspace}.",
      openWorkspace: "Open the workspace",
      headline: "{inviter} invited you to join {workspace}",
      subline: "A {kind} workspace on FinanceOS. Sent to {email}, expires {when}.",
      kindBusiness: "business",
      kindPersonal: "personal",
      signedOutBody: "Sign in, or create an account, with {email} to accept. Come back to this link afterwards if it doesn't open by itself.",
      signInAccept: "Sign in to accept",
      createAccount: "Create an account",
      differentEmailTitle: "This invitation is for a different email",
      differentEmailBody: "It was sent to {email}, but you're signed in as {signedInAs}. Only the invited address can accept it.",
      signInInvited: "Sign in with the invited email",
      sameAccountHint: "Should it be this account? Ask {inviter} to invite {signedInAs} instead.",
      verifyTitle: "Verify your email first",
      verifyBody: "To keep invitations safe, only a verified address can accept one. Confirm {email} with the link we emailed you, then open this invitation again.",
      verifyMine: "Verify my email",
      acceptAndOpen: "Accept and open {workspace}",
      welcomeToast: "Welcome to {workspace}",
      fullTitle: "The workspace is full",
      acceptFailedTitle: "Couldn't accept the invitation",
      planFullHint: "Ask {inviter} to upgrade their plan or free up a seat, then try again.",
      verifyEmailLink: "Verify your email",
      rateLimitedTitle: "Too many attempts",
      rateLimitedBody: "Wait a minute, then open the invitation link again.",
      invalidTitle: "This invitation link doesn't work",
      invalidBody: "It may be incomplete, or a newer invitation replaced it. Open the latest invitation email, or ask the person who invited you to send it again.",
      goToApp: "Go to FinanceOS",
      signIn: "Sign in",
      genericError: "Something went wrong. Try again."
    }
  },
  welcome: {
    previewLine: "৳15,000.00 · Office Rent · from bKash · today"
  },
  workspaceSettings: {
    namePlaceholder: "Acme Studio"
  }
} as const;
