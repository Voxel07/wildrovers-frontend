// Shapes of the JSON the backend returns. Fields the backend may leave out (or that only
// some endpoints fill in) are optional. Dates: epoch ms (number) or ISO strings for
// LocalDate / LocalDateTime values.

export interface Address {
  id?: number;
  street?: string | null;
  state?: string | null;
  postcode?: number | null;
  streetNumber?: number | null;
  addressSupplements?: string | null;
}

export interface Phone {
  id?: number;
  number: string;
  type?: string | null;
}

export interface User {
  id: number;
  email?: string | null;
  userName: string;
  firstName?: string | null;
  lastName?: string | null;
  role?: string | null;
  isActive?: boolean;
  active?: boolean;
  lastLogin?: number | null;
  /** Last login or session refresh (epoch ms); shown as "zuletzt online". */
  lastSeen?: number | null;
  lastLoginIp?: string | null;
  lastLoginCountry?: string | null;
  regDate?: number | null;
  address?: Address | null;
  photoUrl?: string | null;
  backgroundUrl?: string | null;
  phrase?: string | null;
  /** yyyy-MM-dd */
  birthday?: string | null;
  visitedOps?: number | null;
  /** Banner on the team card, set by the user (plain text, at most 15 characters). */
  ribbon?: string | null;
  /** Banner color as #rrggbb; null for the default color. */
  ribbonColor?: string | null;
  hasPaidCurrentYear?: boolean;
  /** False for Frischlinge and for members in the year they became one; missing when not computed. */
  feeDueCurrentYear?: boolean | null;
  /** yyyy-MM-dd: when the account became Mitglied; the fee is first due the year after. */
  memberSince?: string | null;
  /** yyyy-MM-dd: the day the user joined the team, set on the profile; null shows the registration date. */
  joinedOn?: string | null;
  paidYears?: number[];
  pendingEmail?: string | null;
  canCreateCategory?: boolean;
  isBlocked?: boolean;
  eventsAttended?: number;
  forumPostCount?: number;
  forumAnswerCount?: number;
  forumTopicCount?: number;
  forumCategoryCount?: number;
  lastForumActivity?: number | null;
  phones?: Phone[];
  oidcLinked?: boolean;
  [key: string]: unknown;
}

/** GET /user/me?stats=true */
export interface UserWithStats extends User {
  /** Attended events per year, e.g. { "2025": 4, "2026": 2 } */
  eventsAttendedByYear?: Record<string, number>;
  /** Attended events, newest first; date is the ISO day, e.g. "2026-05-01". */
  attendedEvents?: AttendedEvent[];
}

export interface AttendedEvent {
  id: number;
  title: string;
  date: string;
}

export interface ForumCategory {
  id: number;
  category: string;
  creationDate?: number;
  topicCount?: number;
  position?: number;
  visibility?: string | null;
  /** Minimum role that may create topics and posts; null: everyone who can read the category. */
  postRole?: string | null;
  /** User name of the creator, "deleted" for removed accounts. */
  creator?: string;
  /** Id of the creator (null for removed accounts); ownership is decided by id. */
  creatorId?: number | null;
  [key: string]: unknown;
}

/** The most recently active post of a topic (newest post or newest answer). */
export interface LatestPost {
  id: number;
  title: string;
  creator: string;
  creationDate: number;
  lastActivityAt?: number | null;
}

export interface ForumTopic {
  id: number;
  topic: string;
  creationDate?: number;
  postCount?: number;
  views?: number;
  /** User name of the creator, "deleted" for removed accounts. */
  creator?: string;
  /** Id of the creator (null for removed accounts); ownership is decided by id. */
  creatorId?: number | null;
  categoryId?: number;
  categoryName?: string;
  latestPost?: LatestPost | null;
  allViewed?: boolean | null;
  /** Minimum role that may create posts in this topic's category. */
  postRole?: string | null;
  /** "TREASURY" for the Teamkasse topic (team cash instead of posts); "FEES" for the Mitgliedsbeiträge topic (one post per year with the fee list). */
  specialType?: string | null;
  /** Set on a topic shown before the server confirmed it. */
  isOptimistic?: boolean;
  [key: string]: unknown;
}

export interface ForumPost {
  id: number;
  title: string;
  content: string;
  creationDate: number;
  editDate?: number | null;
  views?: number;
  likes?: number;
  dislikes?: number;
  answerCount?: number;
  /** User name of the creator, "deleted" for removed accounts. */
  creator?: string;
  /** Id of the creator (null for removed accounts); ownership is decided by id. */
  creatorId?: number | null;
  creatorPhotoUrl?: string | null;
  viewed?: boolean;
  topicId?: number;
  topicName?: string;
  categoryId?: number;
  categoryName?: string;
  polls?: Poll[];
  /** Creation or newest answer (epoch ms); topic pages sort by it. */
  lastActivityAt?: number | null;
  /** Listed first in its topic (set by Vorstand/Admin). */
  pinned?: boolean;
  /** Takes no new answers from members (set by Vorstand/Admin). */
  locked?: boolean;
  /** The reader's own vote; set on the single-post request. */
  myVote?: 'LIKE' | 'DISLIKE' | null;
  /** Post lists: author and time of the newest answer. */
  lastAnswerCreator?: string | null;
  lastAnswerAt?: number | null;
  [key: string]: unknown;
}

/** One result of /forum/search: a post matching in itself or in one of its answers. */
export interface ForumSearchHit {
  postId: number;
  title: string;
  creator: string;
  creationDate: number;
  topicId: number;
  topicName: string;
  categoryId: number;
  categoryName: string;
  postMatches: boolean;
  /** Newest matching answer when the post itself does not match. */
  answerId?: number | null;
  answerCreator?: string | null;
  matchingAnswers: number;
  matchedAt: number;
  snippet: string;
}

export interface ForumAnswer {
  id: number;
  content: string;
  creationDate: number;
  editDate?: number | null;
  likes?: number;
  dislikes?: number;
  /** User name of the creator, "deleted" for removed accounts. */
  creator?: string;
  /** Id of the creator (null for removed accounts); ownership is decided by id. */
  creatorId?: number | null;
  creatorPhotoUrl?: string | null;
  /** The reader's vote: "LIKE", "DISLIKE" or null. */
  myVote?: 'LIKE' | 'DISLIKE' | null;
  postId?: number;
  [key: string]: unknown;
}

export interface PollOption {
  id: number;
  optionText: string;
  votes: number;
  /** yyyy-MM-dd */
  optionDate?: string | null;
  /** yyyy-MM-dd */
  optionEndDate?: string | null;
  eventId?: number | null;
  /** Optional http(s) link with more information about this option. */
  link?: string | null;
  voterNames?: string[] | null;
  [key: string]: unknown;
}

export interface Poll {
  id: number;
  question: string;
  options: PollOption[];
  allowMultiple?: boolean;
  /** Most options one user may choose when allowMultiple is set; null means no limit. */
  maxVotes?: number | null;
  anonymous?: boolean;
  /** http(s) link with more information. */
  link?: string | null;
  creatorId?: number | null;
  closingDate?: string | null;
  closed?: boolean;
  [key: string]: unknown;
}

/** One member's quantity of an item in a collective order. */
export interface OrderEntry {
  id: number;
  userId: number;
  userName: string;
  quantity: number;
  paid: boolean;
  /** The organizer handed the item out to this member. */
  handedOut?: boolean;
  /** The member confirmed having received it. */
  received?: boolean;
}

export interface OrderItem {
  id: number;
  name: string;
  /** Euro per piece; null when unknown. */
  price: number | null;
  /** Optional http(s) link, e.g. the product page. */
  link?: string | null;
  /** Sum of all entries. */
  quantity: number;
  /** Member who added the item to the open order; null for the organizer's items. */
  addedById?: number | null;
  addedByName?: string | null;
  /** yyyy-MM-dd: day the organizer ordered it at the shop; missing or null while not ordered. */
  orderedOn?: string | null;
  /** Optional http(s) link to follow the shipment. */
  trackingLink?: string | null;
  /** yyyy-MM-dd: day the item arrived with the organizer; missing or null while not delivered. */
  deliveredOn?: string | null;
  entries: OrderEntry[];
}

/** A collective order (Sammelbestellung) in a forum post, as GET /forum/order returns it. */
export interface CollectiveOrder {
  id: number;
  postId: number;
  title: string;
  description: string | null;
  link: string | null;
  /** yyyy-MM-dd, last day to sign up; missing or null when the organizer closes it by hand. */
  closingDate?: string | null;
  closed: boolean;
  closedAt: number | null;
  creatorId: number | null;
  creatorName: string | null;
  /** Organizer (creator of the order or post) or moderator. */
  canManage: boolean;
  /** Open for sign-ups. */
  canJoin: boolean;
  /** Members from Frischling up may add items while the order is open. */
  allowMemberItems?: boolean;
  /** The viewer may add items now (organizer, or allowed member while open). */
  canAddItems?: boolean;
  items: OrderItem[];
}

export type AttendanceStatus = 'YES' | 'NO' | 'MAYBE';

export interface EventAttendance {
  id?: number;
  status: AttendanceStatus | string;
  userId?: number;
  userName?: string;
  [key: string]: unknown;
}

export interface WrEvent {
  id: number;
  title: string;
  description?: string | null;
  /** ISO LocalDateTime */
  eventDate: string;
  /** ISO LocalDateTime */
  eventEndDate?: string | null;
  location?: string | null;
  creatorName?: string | null;
  forumPostUrl?: string | null;
  forumPostId?: number | null;
  reusesForumPost?: boolean;
  attendances?: EventAttendance[];
  attendanceCounts?: Partial<Record<AttendanceStatus, number>>;
  myAttendanceStatus?: AttendanceStatus | null;
  nonRespondents?: string[];
  packingProgress?: PackingProgress | null;
  [key: string]: unknown;
}

export interface PackingProgress {
  name: string;
  sharedRequired: number;
  sharedPacked: number;
}

export interface GalleryEntry {
  id: number;
  title: string;
  url: string;
  /** yyyy-MM-dd */
  date?: string | null;
  location?: string | null;
  creatorName?: string | null;
  [key: string]: unknown;
}

/** Severity of a message shown by AlertsManager. */
export type AlertSeverity = 'success' | 'info' | 'warning' | 'error';

/** Text of one version of the team rules. */
/**
 * One bylaw section. Its number (§5, §5.1) follows from its place and level in the list; versions
 * from before automatic numbering store it in front of the heading ("§5 Mitgliedsbeitrag").
 */
export interface TeamRulesBylaw {
  /** Stable id, so a section is recognised across versions even when its number changes. */
  id?: string | null;
  /** Heading without the number. */
  section: string;
  /** 0 = §5, 1 = §5.1, 2 = §5.1.1; missing means 0. */
  level?: number | null;
  paragraphs: string[];
}

export interface TeamRulesContent {
  general: Array<{ title: string; text: string }>;
  bylaws: TeamRulesBylaw[];
}

/** A published version of the team rules (/rules/versions); `content` only on single versions. */
export interface TeamRulesVersion {
  id: number;
  versionNumber: number;
  label: string;
  changeNote?: string | null;
  /** yyyy-MM-dd */
  effectiveFrom?: string | null;
  createdAt: number;
  createdByName?: string | null;
  /** Last edit after publishing (epoch ms); null if never edited. */
  updatedAt?: number | null;
  updatedByName?: string | null;
  /** The version in force (the newest). */
  current: boolean;
  content?: TeamRulesContent;
}
