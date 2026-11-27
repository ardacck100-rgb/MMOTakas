import type tr from './tr';

type DeepString<T> = { [K in keyof T]: T[K] extends string ? string : DeepString<T[K]> };

const en: DeepString<typeof tr> = {
  common: {
    appName: 'MMOTakas', loading: 'Loading…', retry: 'Retry', save: 'Save', cancel: 'Cancel', confirm: 'Confirm', delete: 'Delete', edit: 'Edit', send: 'Send',
    seeAll: 'See all', search: 'Search', filters: 'Filters', apply: 'Apply', reset: 'Reset', close: 'Close', next: 'Next', back: 'Back', done: 'Done', yes: 'Yes', no: 'No',
    optional: 'optional', offline: 'You are offline — showing cached data', error: 'Something went wrong', empty: 'Nothing here yet', loginRequired: 'Please sign in to continue',
    login: 'Sign in', report: 'Report', share: 'Share', online: 'Online', lastSeen: 'Last seen {{time}}', all: 'All',
  },
  time: { now: 'now', minutes: '{{count}}m ago', hours: '{{count}}h ago', days: '{{count}}d ago' },
  tabs: { home: 'Home', explore: 'Explore', create: 'Sell', messages: 'Messages', profile: 'Profile' },
  auth: {
    welcome: 'Welcome back, warrior', welcomeSub: 'Sign in to trade your items safely', loginField: 'Username or email', password: 'Password', forgot: 'Forgot password',
    noAccount: "Don't have an account?", register: 'Sign up', createAccount: 'Create account', registerSub: 'Your gateway to safe trading with thousands of players',
    username: 'Username', email: 'Email', displayName: 'Display name', passwordHint: 'At least 8 characters, letters and numbers',
    acceptTerms: 'I accept the terms of use and privacy policy', haveAccount: 'Already have an account?', resetTitle: 'Reset password',
    resetSub: "We'll email you a 6-digit code", sendCode: 'Send code', code: 'Verification code', newPassword: 'New password', resetDone: 'Password updated, you can sign in',
    captchaTitle: 'Verify you are human', guest: 'Browse as guest',
  },
  home: {
    greeting: 'Hi, {{name}} 👋', greetingGuest: 'The new home of MMORPG trading', searchPlaceholder: 'Search items, games or sellers…', featured: 'Featured', latest: 'Latest listings',
    popularGames: 'Popular games', recentTrades: 'Recent trades', trending: 'Trending items', topSellers: 'Top sellers', listings: '{{count}} listings', tradedBetween: '{{a}} ↔ {{b}}', from: 'from {{price}}',
  },
  listing: {
    type: { SELL: 'For sale', BUY: 'Wanted', TRADE: 'Trade' },
    status: { PENDING_REVIEW: 'Pending review', ACTIVE: 'Active', RESERVED: 'Reserved', SOLD: 'Sold', EXPIRED: 'Expired', REMOVED: 'Removed' },
    acceptsTrade: 'Open to trade', tradeWants: 'Wants in trade', quantity: 'Quantity', upgrade: 'Upgrade', server: 'Server', category: 'Category', description: 'Description', details: 'Details',
    views: '{{count}} views', favorites: '{{count}} favorites', seller: 'Seller', makeOffer: 'Make offer', message: 'Message', publicChat: 'Listing chat', similar: 'Similar listings',
    priceHistory: 'Price history', negotiable: 'No price — offers welcome', yourListing: 'This is your listing', markSold: 'Mark as sold', markReserved: 'Reserve', reactivate: 'Republish',
    bump: 'Bump', remove: 'Remove listing', removeConfirm: 'Remove this listing?', bumped: 'Listing bumped to top',
    safetyTip: 'Safety: never move payments off-platform and never share your account password.', activeListings: '{{count}} active listings',
  },
  create: {
    title: 'Create listing', editTitle: 'Edit listing', step1: 'Game', step2: 'Details', step3: 'Price & Media', chooseGame: 'Which game?', chooseServer: 'Choose server',
    chooseCategory: 'Choose category', item: 'Item (catalog)', itemSearch: 'Search item…', titleLabel: 'Title', titlePlaceholder: 'e.g. Raptor +8 clean',
    descPlaceholder: 'Bonuses, delivery method, notes…', listingType: 'Listing type', price: 'Price', currency: 'Currency', acceptsTrade: 'I accept trade offers',
    tradeWantsPlaceholder: 'What do you want in trade?', media: 'Photos & video', addPhoto: 'Photo', addVideo: 'Video', maxMedia: 'Up to 10 photos and 1 video', publish: 'Publish',
    published: 'Your listing is live! 🎉', pendingReview: 'Your listing will go live after moderation', updated: 'Listing updated', uploading: 'Uploading…',
  },
  search: {
    title: 'Explore', placeholder: 'What are you looking for?', game: 'Game', server: 'Server', minPrice: 'Min price', maxPrice: 'Max price', type: 'Listing type', tradeOnly: 'Open to trade',
    sort: 'Sort', sorts: { newest: 'Newest', price_asc: 'Price ↑', price_desc: 'Price ↓', popular: 'Popular' }, results: 'Results', noResults: 'No results. Try relaxing the filters.',
    following: 'Following', games: 'Games', users: 'Users', items: 'Items',
  },
  offer: {
    title: 'Trade offer', newTitle: 'Send offer', give: 'I will give', want: 'I want from them', addLine: 'Add line', lineDesc: 'What? (e.g. 500M Gold, Raptor +7)', amount: 'Amount (optional)',
    myListings: 'Add from my listings', message: 'Message', messagePlaceholder: 'Explain your offer…', duration: 'Valid for', hours: '{{count}} hours', send: 'Send offer', sent: 'Offer sent 🤝',
    accept: 'Accept', reject: 'Reject', counter: 'Counter', withdraw: 'Withdraw', expiresIn: 'Expires in {{time}}', expired: 'Expired', inbox: 'Incoming', outbox: 'Outgoing', offers: 'Offers',
    status: { PENDING: 'Pending', ACCEPTED: 'Accepted', REJECTED: 'Rejected', CANCELLED: 'Cancelled', EXPIRED: 'Expired', COUNTERED: 'Countered' },
    acceptConfirm: 'Accepting starts the trade and reserves the listing. Are you sure?', goTrade: 'Go to trade', atLeastOne: 'Add at least one line',
  },
  trade: {
    title: 'Trade', trades: 'My trades', status: { IN_PROGRESS: 'In progress', COMPLETED: 'Completed', CANCELLED: 'Cancelled', DISPUTED: 'Disputed' },
    steps: { accepted: 'Offer accepted', delivery: 'Delivery', confirm: 'Mutual confirmation', review: 'Review' },
    confirm: 'I completed the delivery', confirmHint: 'The trade completes when both sides confirm. Do not confirm before receiving!', confirmed: 'You confirmed',
    waiting: 'Waiting for the other party', cancel: 'Cancel trade', cancelReason: 'Reason', dispute: 'Report a problem', disputeReason: 'What happened? (at least 10 characters)',
    disputeSent: 'Dispute opened, moderators will review', review: 'Review', reviewTitle: 'How was your trade with {{name}}?', reviewComment: 'Your comment (optional)',
    reportScam: 'I was scammed — report as scammer', reviewSent: 'Thanks for your review!', reviewed: 'Reviewed', chat: 'Open chat', escrowSoon: 'Escrow system coming soon',
  },
  chat: {
    title: 'Messages', empty: 'No messages yet. Start a chat by making an offer!', placeholder: 'Type a message…', typing: 'typing…', read: 'Read', sent: 'Sent', photo: '📷 Photo',
    file: '📎 File', offerCard: 'Trade offer', viewOffer: 'View offer', deleted: 'This message was deleted', publicHint: 'This chat is public. Message the seller for private matters.', attach: 'Attach',
  },
  profile: {
    title: 'Profile', level: 'Level {{level}}', trust: 'Trust score', rating: 'Rating', trades: 'Trades', followers: 'Followers', following: 'Following', follow: 'Follow', unfollow: 'Unfollow',
    badges: 'Badges & Achievements', reviews: 'Reviews', listings: 'Listings', verified: 'Verified Member', emailVerified: 'Email verified', phoneVerified: 'Phone verified',
    memberSince: 'Member since {{date}}', myListings: 'My listings', myOffers: 'My offers', myTrades: 'My trades', favorites: 'Favorites & Following', notifications: 'Notifications',
    settings: 'Settings', xpToNext: '{{xp}} XP to next level', pendingOffers: '{{count}} pending offers', activeTrades: '{{count}} active trades', noReviews: 'No reviews yet', reportUser: 'Report user',
  },
  settings: {
    title: 'Settings', account: 'Account', editProfile: 'Edit profile', bio: 'About me', avatar: 'Profile photo', security: 'Security & Verification', verifyEmail: 'Verify email',
    verifyPhone: 'Verify phone', phone: 'Phone (+1…)', codeSent: 'Code sent to {{to}}', verified: 'Verified ✔', changePassword: 'Change password', currentPassword: 'Current password',
    language: 'Language', logout: 'Sign out', logoutAll: 'Sign out of all devices', version: 'Version {{v}}', passwordChanged: 'Password changed, please sign in again',
  },
  notifications: { title: 'Notifications', markAll: 'Mark all as read', empty: 'No notifications. The trading world is quiet… for now.' },
  favorites: { title: 'Favorites', listings: 'Listings', sellers: 'Sellers', games: 'Games' },
  report: {
    title: 'Report', type: 'Report type', types: { SCAM: 'Scam', SPAM: 'Spam', FAKE_LISTING: 'Fake listing', ABUSE: 'Abuse', OTHER: 'Other' },
    reason: 'Description (at least 10 characters)', evidence: 'Add evidence (screenshot)', sent: 'Report received. Thank you!',
  },
  game: { follow: 'Follow', following: 'Following', servers: 'Servers', allServers: 'All servers', followers: '{{count}} followers' },
};

export default en;
