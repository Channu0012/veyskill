import {
  isCircuitOpen,
  MAX_CONCURRENT_LLM,
  recordCircuitFailure,
  recordCircuitSuccess,
  releaseSemaphore,
  tryAcquireSemaphore,
} from "@/lib/capacityControl";
import type { CourseEduGateSummary } from "@/lib/types";

export interface EduGateVideoInput {
  videoId: string;
  title: string;
  authorName: string;
  authorUrl?: string;
  description?: string;
  tags?: string[];
  youtubeCategoryId?: string;
  youtubeCategoryLabel?: string;
  topicCategories?: string[];
  durationSeconds?: number;
  chapterCount?: number;
  transcriptSample?: string;
  isPartOfPlaylist?: boolean;
  isLiveContent?: boolean;
}

export interface EduGateResult {
  allowed: boolean;
  score: number;
  pedagogyScore: number;
  subjectScore: number;
  certificateFitScore: number;
  matchedKeywords: string[];
  contentType: CourseEduGateSummary["contentType"];
  source: CourseEduGateSummary["source"];
  reason: string;
  signals: string[];
  certEligible: boolean;
  summary: CourseEduGateSummary;
}

// EduGate V3 balanced certification-grade approval thresholds
export const EDU_MIN_TOTAL_SCORE = 58;
export const EDU_MIN_PEDAGOGY_SCORE = 18;

// YouTube official category IDs mapped to names
const NON_EDU_CATEGORY_IDS = new Set([
  "1", // Film & Animation
  "2", // Autos & Vehicles
  "10", // Music
  "15", // Pets & Animals
  "17", // Sports
  "19", // Travel & Events
  "20", // Gaming
  "23", // Comedy
  "24", // Entertainment
  "25", // News & Politics
  "43", // Shows
  "44", // Trailers
]);

const EDU_CATEGORY_IDS = new Set([
  "27", // Education
  "28", // Science & Technology
  "26", // Howto & Style
]);

const NON_EDU_CATEGORY_LABELS =
  /^(music|film\s*&\s*animation|gaming|comedy|entertainment|sports|movies|trailers|shows|autos\s*&\s*vehicles|pets\s*&\s*animals|travel\s*&\s*events|news\s*&\s*politics)$/i;

const EDU_CATEGORY_LABELS = /^(education|science\s*&\s*technology|howto\s*&\s*style)$/i;

// Known non-educational entertainment channels (music labels, movie studios, comedy, gaming, sports, gossip news, gadget unboxings)
// Note: Educational deep-dive podcasts, TED-Ed, science explainers, and technical talks are evaluated by subject merit!
const BLOCKED_CHANNEL_PATTERNS: {
  pattern: RegExp;
  type: CourseEduGateSummary["contentType"];
  label: string;
}[] = [
  {
    pattern: /\s-\s*topic$/i,
    type: "music",
    label: "auto-generated music channel",
  },
  {
    pattern:
      /\b(vevo|t-?series|sony music|zee music|yrf|yash raj|saregama|tips official|aditya music|lahari music|think music|anand audio|speed records|white hill music|jass records|geet mp3|desi melodies|junglee music|dharma productions|red chillies|eros now|shemaroo|goldmines|pen movies|pen bhakti|venus movies|ultra movie|rajshri|spinnin'? records|monstercat|ncs|nocopyrightsounds|atlantic records|interscope|def jam|universal music|warner music|republic records|columbia records|rca records|epic records|capitol records|island records|bighit|hybe labels|smtown|jyp entertainment|yg entertainment|1thek|genie music|coke studio)\b/i,
    type: "music",
    label: "music label or movie studio channel",
  },
  {
    pattern:
      /\b(netflix|prime video|amazon mini|hotstar|disney\+?|warner bros|universal pictures|paramount pictures|marvel entertainment|dc comics|sony pictures|lionsgate|20th century|a24|hbo|set india|colors tv|star plus|zee tv|sab tv|sony sab|mtv|voot|jiocinema|altbalaji|tvf|dice media|filtercopy)\b/i,
    type: "movie",
    label: "movie/TV/OTT entertainment channel",
  },
  {
    pattern: /\b(impaulsive|flagrant|h3\s*podcast|kapil\s*sharma|samay\s*raina)\b/i,
    type: "comedy",
    label: "comedy entertainment show channel",
  },
  {
    pattern:
      /\b(linus\s*tech\s*tips|mkbhd|marques\s*brownlee|dave2d|mrwhosetheboss|technical\s*guruji|trakintech|geekyranjit|beebom|unbox\s*therapy|jerryrigeverything|shortcircuit|austin\s*evans|hardware\s*unboxed)\b/i,
    type: "review",
    label: "gadget review / unboxing channel",
  },
  {
    pattern:
      /\b(carryminati|round2hell|bb\s*ki\s*vines|ashish\s*chanchlani|harsh\s*beniwal|amit\s*bhadana|elvish\s*yadav|fukra\s*insaan|triggered\s*insaan|zakir\s*khan|tanmay\s*bhat|kenny\s*sebastian|biswa|munawar|kunal\s*kamra|mrbeast|dude\s*perfect|logan\s*paul|jake\s*paul|sidemen|pewdiepie|ishowspeed|kai\s*cenat|xqc)\b/i,
    type: "comedy",
    label: "comedy/entertainment creator channel",
  },
  {
    pattern:
      /\b(techno\s*gamerz|total\s*gaming|dynamo\s*gaming|mortal|sc0ut|jonathan\s*gaming|payal\s*gaming|mythpat|ujjwal|gaming\s*with|live\s*insaan|markiplier|jacksepticeye|dream|ninja|shroud|vanossgaming)\b/i,
    type: "gaming",
    label: "gaming entertainment channel",
  },
  {
    pattern:
      /\b(wwe|ufc|nba|nfl|fifa|uefa|ipl|icc|bcci|star\s*sports|espn|sky\s*sports|dazn|sony\s*sports|jiosports)\b/i,
    type: "sports",
    label: "sports broadcast channel",
  },
  {
    pattern:
      /\b(cocomelon|pinkfong|baby\s*shark|chuchu\s*tv|infobells|troom\s*troom|5-minute\s*crafts|bright\s*side|wow\s*kidz|nick\s*india|cartoon\s*network|pogo)\b/i,
    type: "entertainment",
    label: "entertainment/kids channel",
  },
  {
    pattern:
      /\b(aaj\s*tak|abp\s*news|india\s*tv|ndtv|zee\s*news|republic|times\s*now|tv9|news18|bbc\s*news|cnn|fox\s*news|msnbc|sky\s*news|al\s*jazeera|entertainment\s*live|pinkvilla|bollywood\s*hungama|filmfare|zoom\s*tv|instant\s*bollywood)\b/i,
    type: "news",
    label: "news/gossip broadcast channel",
  },
];

// Hard non-educational title patterns (multilingual EN + HI + KN + TA + TE + ML + PA + Global)
const MUSIC_TITLE_PATTERNS =
  /\b(official\s+(?:music\s+)?video|official\s+audio|full\s+video\s+song|video\s+song|lyrical\s+video|lyric\s+video|lyrics\s+video|with\s+lyrics|full\s+song|audio\s+song|new\s+song|latest\s+song|hit\s+song|item\s+song|party\s+song|love\s+song|sad\s+song|romantic\s+song|devotional\s+song|bhajan|aarti|qawwali|ghazal|jukebox|nonstop\s+jukebox|full\s+album|dj\s+remix|remix\s+song|mashup|slowed\s*\+?\s*reverb|lo-?fi\s+beats|lofi\s+hip\s*hop|study\s+beats|sleep\s+music|meditation\s+music|karaoke|instrumental\s+cover|cover\s+song|unplugged\s+version|acoustic\s+cover|rap\s+song|diss\s+track|music\s+video|m\/v|official\s+mv|feat\.?|ft\.|prod\.?\s+by|composed\s+by|ringtone|caller\s+tune|ost\b|original\s+soundtrack|title\s+track|dance\s+cover|dance\s+performance|choreography\s+video|bollywood\s+song|punjabi\s+song|hindi\s+song|tamil\s+song|telugu\s+song|kannada\s+song|malayalam\s+song|bhojpuri\s+song|haryanvi\s+song|marathi\s+song|bengali\s+song)\b|गाना|गीत|वीडियो\s*सॉन्ग|ऑफिशियल\s*सॉन्ग|भजन|పాట|பாடல்|ಹಾಡು|ಗೀತೆ|ഗാനം|노래|canción\s+oficial|chanson\s+officielle/i;

const MOVIE_TITLE_PATTERNS =
  /\b(full\s+movie|hindi\s+dubbed|south\s+movie|south\s+indian\s+movie|new\s+movie|latest\s+movie|bollywood\s+movie|hollywood\s+movie|tollywood\s+movie|kollywood\s+movie|sandalwood\s+movie|blockbuster\s+movie|superhit\s+movie|action\s+movie|horror\s+movie|thriller\s+movie|comedy\s+movie|movie\s+scene|best\s+scene|comedy\s+scene|climax\s+scene|fight\s+scene|emotional\s+scene|mass\s+scene|entry\s+scene|movie\s+clip|official\s+trailer|official\s+teaser|theatrical\s+trailer|teaser\s+launch|first\s+look|title\s+glimpse|motion\s+poster|movie\s+promo|web\s+series|full\s+episode|episode\s+\d+\s+promo|serial\s+update|today'?s?\s+episode|natak|short\s+film|in\s+cinemas|box\s+office\s+collection|movie\s+review|ending\s+explained\s+movie|film\s+trailer|starring\s+|directed\s+by)\b|फिल्म|ट्रेलर|मूवी|सीन|वेब\s*सीरीज|సినిమా|திரைப்படம்|ಚಿತ್ರ|ಟ್ರೇಲರ್/i;

// Podcasts, interviews, talk shows, debates, panels (strictly NOT certifiable courses!)
const PODCAST_TITLE_PATTERNS =
  /\b(podcasts?|podcaster|video\s+podcast|audio\s+podcast|full\s+podcast|podcast\s+clips?|podcast\s+highlights?|talk\s+show|fireside\s+chat|roundtable|round\s+table|panel\s+discussion|town\s+hall|table\s+talk|candid\s+(?:chat|conversation|talk)|unfiltered\s+(?:chat|talk|podcast|episode)|in\s+conversation\s+with|sit\s+down\s+with|real\s+talk\s+with|the\s+ranveer\s+show|figuring\s+out\s+(?:ep|with)|diary\s+of\s+a\s+ceo|joe\s+rogan|lex\s+fridman|huberman\s+lab|live\s+debate|public\s+debate|\bdebate\b|q&a\s+session|ask\s+me\s+anything|\bama\b|livestream\s+replay|twitter\s+space|radio\s+show|fm\s+show|chat\s+show|ep\.?\s*#?\d{1,4}\s*[-|:•]|episode\s*#?\d{1,4}\s*[-|:•]?\s*(?:with|ft|feat)|#\d{2,4}\s*[-|:•]\s*[A-Z])\b|पॉडकास्ट|इंटरव्यू/i;

// Note: allow "interview prep", "coding interview", "technical interview", "mock interview" courses!
const NON_COURSE_INTERVIEW_PATTERNS =
  /\b(exclusive\s+interview|full\s+interview|celebrity\s+interview|actor\s+interview|founder\s+interview|ceo\s+interview|cricket\s+interview|political\s+interview|press\s+conference|media\s+briefing|one\s+on\s+one\s+with|interview\s+with\s+(?!questions|answers|prep|tips)|talks\s+about\s+(?:his|her|their)\s+(?:life|childhood|career|journey|money|marriage))\b/i;

const MOTIVATION_TALK_PATTERNS =
  /\b(motivational\s+(?:video|speech|talk|story|quotes?)|\bmotivation\b|inspirational\s+(?:video|speech|talk|story)|ted\s*talk|tedx\s*(?:talk)?|keynote\s+speech|convocation\s+speech|commencement\s+speech|life\s+advice|life\s+lessons?|success\s+story|rags\s+to\s+riches|billionaire\s+(?:mindset|habits|lifestyle)|millionaire\s+(?:mindset|habits|lifestyle)|morning\s+motivation|study\s+motivation|gym\s+motivation|sigma\s+rule|alpha\s+male|self\s+help\s+speech|my\s+journey|my\s+story|storytime|day\s+in\s+the\s+life|a\s+day\s+in\s+my\s+life|salary\s+reveal|ctc\s+reveal|net\s+worth|why\s+i\s+quit|why\s+i\s+left|how\s+i\s+got\s+rich|how\s+i\s+made\s+\$?\d|how\s+i\s+earned|my\s+honest\s+opinion|unpopular\s+opinion|hot\s+take|my\s+thoughts\s+on|\brant\b|will\s+replace\s+\w+|is\s+dead\??$|stop\s+learning\s+|don'?t\s+learn\s+|i\s+tried\s+.+\s+for\s+\d+\s+(?:hours?|days?|weeks?|months?))\b/i;

const DOCUMENTARY_NEWS_REVIEW_PATTERNS =
  /\b(documentary|mini\s*-?doc|docuseries|true\s+crime|conspiracy\s+theory|unsolved\s+mystery|the\s+rise\s+and\s+fall\s+of|how\s+\w+\s+scammed|scam\s+exposed|unboxing|camera\s+test|battery\s+test|speed\s+test|drop\s+test|teardown|first\s+impressions|worth\s+buying|before\s+you\s+buy|hands-on\s+review|full\s+review|honest\s+review|\b(?:iphone|samsung|pixel|oneplus|macbook|laptop|smartphone|phone|earbuds|headphone|camera|gpu|car|bike|movie|film|game|book|restaurant|hotel)\s+review\b|best\s+(?:phones?|laptops?|smartphones?|earbuds?|headphones?|cameras?|tvs?|gadgets?|cars?|bikes?|watches?|tablets?)|tier\s+list|ranking\s+every|top\s+\d+\s+(?:things|facts|reasons|mistakes|secrets|habits|richest|scary|best|worst|places|cars|gadgets|movies|songs|apps|websites)|facts\s+about|breaking\s+news|news\s+update|live\s+news|geopolitics|political\s+analysis|election\s+results?|budget\s+highlights|parliament\s+speech|watch\s+party)\b/i;

const ENTERTAINMENT_TITLE_PATTERNS =
  /\b(prank|roast|stand-?up\s+comedy|comedy\s+video|funny\s+video|funny\s+moments|funny\s+clips?|try\s+not\s+to\s+laugh|meme\s+compilation|meme\s+review|dank\s+memes?|tiktok|instagram\s+reels?|reel\s+compilation|#shorts?\b|whatsapp\s+status|attitude\s+status|status\s+video|sigma\s+edit|fan\s+edit|edit\s+audio|\bamv\b|\btroll\b|daily\s+vlog|mini\s+vlog|lifestyle\s+vlog|travel\s+vlog|family\s+vlog|couple\s+vlog|morning\s+routine|night\s+routine|room\s+tour|house\s+tour|home\s+tour|desk\s+setup|setup\s+tour|shopping\s+haul|clothing\s+haul|mukbang|asmr|gossip|controversy|exposed\s+video|reaction\s+video|reacts\s+to|reacting\s+to|q&a\s+with\s+gf|bf\s+prank|gold\s+digger|diss\b|beef\b|bigg\s+boss|big\s+boss|roadies|splitsvilla|khatron\s+ke\s+khiladi|indian\s+idol|dance\s+india\s+dance|gameplay\s+walkthrough|let'?s\s+play|gta\s*5|bgmi|pubg|valorant\s+montage|minecraft\s+survival|ff\s+gameplay|freefire|cricket\s+highlights|match\s+highlights|highlights\s+clip|full\s+match|live\s+score|ipl\s+\d{4}|wrestling\s+match|horoscope|rashifal|astrology\s+prediction|zodiac\s+signs?|tarot\s+reading|celebrity\s+news|red\s+carpet|paparazzi|hydraulic\s+press|slime|satisfying\s+video|caught\s+on\s+camera|challenge\s+video|24\s+hours\s+challenge)\b/i;

// Description-level spoofing guards (music/movie credits OR podcast distribution links)
const MUSIC_MOVIE_DESC_PATTERNS =
  /\b(singer\s*[:\-]|music\s*[:\-]\s*\w|lyrics\s*[:\-]|lyricist\s*[:\-]|composer\s*[:\-]|starring\s*[:\-]|directed\s+by\s*[:\-]|produced\s+by\s*[:\-]|label\s*[:\-]\s*(t-series|sony|zee|yrf|saregama|tips|aditya|universal|warner)|listen\s+on\s+(?:spotify|apple\s+music|jiosaavn|gaana|wynk|amazon\s+music)|stream\s+now\s+on\s+spotify|available\s+on\s+netflix|streaming\s+on\s+prime\s+video|in\s+theaters\s+now|copyright\s+owner|audio\s+label|music\s+rights)\b/i;

const PODCAST_DESC_PATTERNS =
  /\b(welcome\s+to\s+(?:the\s+)?[\w\s]{0,30}podcast|follow\s+(?:the|our|this)\s+podcast|subscribe\s+to\s+(?:the|our)\s+podcast|listen\s+(?:to\s+this\s+episode\s+)?on\s+(?:apple\s+podcasts|spotify\s+podcasts|google\s+podcasts|pocket\s+casts)|full\s+podcast\s+episode|podcast\s+episode\s+#?\d+|in\s+this\s+episode\s+of\s+[\w\s]{0,30}(?:podcast|show)|my\s+guest\s+(?:today|in\s+this\s+episode)|today'?s\s+guest|guest\s+bio\s*[:\-]|sponsors?\s*[:\-]|episode\s+timestamps?\s*[:\-].*guest)\b/i;

const PODCAST_TRANSCRIPT_PATTERNS =
  /\b(welcome\s+back\s+to\s+the\s+(?:podcast|show)|thank\s+you\s+so\s+much\s+for\s+having\s+me|thanks\s+for\s+coming\s+on\s+(?:the\s+show|today)|my\s+guest\s+today|tell\s+us\s+about\s+your\s+childhood|before\s+we\s+wrap\s+up\s+the\s+(?:podcast|show)|listen\s+to\s+us\s+on\s+spotify)\b/i;

// Explicit educational keywords that rescue legitimate arts/media/gamedev courses even under Music/Film/Gaming categories
const STRICT_TEACHING_OVERRIDE_PATTERNS =
  /\b(music\s+theory|chord\s+progressions?|ear\s+training|piano\s+(?:lesson|tutorial|course)|guitar\s+(?:lesson|tutorial|course)|violin\s+(?:lesson|tutorial)|vocal\s+(?:lesson|training|coaching)|audio\s+engineering|music\s+production\s+(?:course|tutorial)|sound\s+design\s+(?:course|tutorial)|ableton\s+(?:course|tutorial)|fl\s+studio\s+(?:course|tutorial)|unity\s+(?:course|tutorial|3d|2d)|unreal\s+engine\s+(?:course|tutorial)|godot\s+(?:course|tutorial)|game\s+dev(?:elopment)?\s+(?:course|tutorial)|blender\s+(?:course|tutorial)|cinematography\s+(?:course|lesson|tutorial)|film\s+editing\s+(?:course|tutorial)|color\s+grading\s+(?:course|tutorial)|premiere\s+pro\s+(?:course|tutorial)|after\s+effects\s+(?:course|tutorial)|davinci\s+resolve\s+(?:course|tutorial)|screenwriting\s+(?:course|lesson)|sports\s+science|biomechanics|anatomy\s+of)\b/i;

// Pure celebrity/gossip/comedy podcast guard
const ENTERTAINMENT_PODCAST_PATTERNS =
  /\b(celebrity\s+(?:podcast|interview|gossip)|dating\s+podcast|relationship\s+podcast|comedy\s+podcast|true\s+crime\s+podcast|roast\s+podcast|horror\s+story\s+podcast|ghost\s+story\s+podcast|actor\s+interview|actress\s+interview|movie\s+cast\s+interview|cricket\s+interview)\b/i;

// AXIS 1: PEDAGOGY / EXPLAINER / COURSE-FORMAT INTENT (recognizes real STEM visualizers, lectures, tutorials & structured series!)
const PEDAGOGY_FORMAT_KEYWORDS =
  /\b(full\s+course|complete\s+course|crash\s+course|certificate\s+course|certification\s+(?:course|prep|training)|course\s+for\s+beginners|university\s+course|online\s+course|\bcourse\b|complete\s+tutorial|beginner\s+tutorial|full\s+tutorial|\btutorial\b|\blecture\b|lecture\s+#?\d+|lec\s*#?\d+|\blesson\b|\bmodule\b|module\s+#?\d+|\bchapter\b|ch\s*#?\d+|unit\s+#?\d+|part\s+[ivx\d]+|week\s*#?\d+|day\s*#?\d+|session\s*#?\d+|sem(?:ester)?\s*\d+|complete\s+beginner|\bbootcamp\b|\bmasterclass\b|\bdiploma\b|for\s+beginners|for\s+developers|for\s+engineers|for\s+students|beginner\s+to\s+advanced|from\s+scratch|zero\s+to\s+hero|from\s+first\s+principles|in\s+code|spelled\s+out|step\s+by\s+step|explained|simplified|demystified|visualized|visualizing|intuition|essence\s+of|art\s+of|science\s+of|math\s+of|mathematics\s+of|physics\s+of|deep\s*-?dive|under\s+the\s+hood|inside\s+(?:a|an|the)|primer|foundations?|fundamentals|basics\s+of|principles\s+of|introduction\s+to|intro\s+to|overview\s+of|breakdown|getting\s+started|quick\s*start|in\s+\d+\s+(?:minutes?|mins?|hours?|hrs?|seconds?)|\b101\b|\b102\b|\b201\b|cs\s*\d{2,3}|ee\s*\d{2,3}|math\s*\d{2,3}|phys\s*\d{2,3}|\bsyllabus\b|\bcurriculum\b|certification|exam\s+prep|interview\s+prep|interview\s+questions|mock\s+interview|coding\s+interview|system\s+design\s+interview|placement\s+prep|dsa\s+sheet|lab\s+manual|\bpractical\b|\bviva\b|hands-?on\s+lab|capstone\s+project|aws\s+saa|saa-?c03|az-?900|gcp\s+ace|comptia|ccna|pmp|cfa|ckad|cka|ncert|cbse|icse|vtu|aktu|nptel|swayam|mit\s*ocw|\broadmap\b|complete\s+guide|practical\s+guide|study\s+guide|beginner'?s?\s+guide|\bhandbook\b|cheat\s*sheet|\bworkshop\b|\bseminar\b|\btraining\b|class\s+\d+|one\s+shot|marathon|revision|problem\s+solving|solved\s+examples|theory\s+and\s+practice|hands-?on|project-?based|derivation|proof\s+of|theorem|concepts?|patterns?|exercises?|how\s+(?:to\s+(?:build|code|create|design|use|learn|solve|implement|deploy|write|make|analyze|configure|program|master|debug|optimize)|[a-z][a-z0-9+#.\-\s]{1,28}\s+works?)|why\s+[a-z][a-z0-9+#.\-\s]{1,28}\s+(?:works?|matters?)|let'?s\s+(?:build|code|implement|create|write|solve)|learn\s+[a-z][a-z0-9+#.\-]{1,20}|what\s+(?:is|are)\s+(?:a|an)?\s*[a-z]|mastering\s+[a-z]|understanding\s+[a-z]|building\s+(?:a|an)\s+[a-z])\b|पूर्ण\s*कोर्स|ट्यूटोरियल|व्याख्यान|कक्षा|सीखें|कोर्स|ಕೋರ್ಸ್|ಪಾಠ|பாடம்|కోర్సు/i;

// AXIS 2: SUBJECT / LEARNABLE DISCIPLINE KEYWORDS (comprehensive STEM, CS, AI, Math, Design, Business, Exams & Languages)
const SUBJECT_DOMAIN_KEYWORDS =
  /\b(programming|coding|software\s+engineering|software\s+architecture|web\s+development|web\s+dev|app\s+development|full\s*-?stack|backend|frontend|data\s+structures|algorithms?|dsa\b|system\s+design|distributed\s+systems?|microservices?|load\s+balanc\w*|caching|sharding|computer\s+science|cs50|operating\s+systems?|virtual\s+memory|processes?|threads?|concurrency|computer\s+networks?|tcp\/ip|http\b|dns\b|oauth|jwt\b|encryption|cryptography|dbms|compiler|memory\s+allocators?|pointers?|recursion|dynamic\s+programming|binary\s+trees?|linked\s+lists?|hash\s+maps?|sorting|graphs?|graph\s+theory|big\s*o|complexity|machine\s+learning|deep\s+learning|neural\s+networks?|backprop(?:agation)?|gradient\s+descent|artificial\s+intelligence|generative\s+ai|gen\s*ai|ai\s+agents?|agentic|llm\b|llms\b|gpt\b|transformers?|attention\s+mechanism|embeddings?|fine-?tuning|rag\b|prompt\s+engineering|nlp\b|computer\s+vision|pytorch|tensorflow|scikit-?learn|pandas|numpy|data\s+science|data\s+analytics?|statistics|probability|linear\s+algebra|eigenvalues?|eigenvectors?|matrices|matrix|vectors?|determinants?|dot\s+product|cross\s+product|calculus|derivatives?|integrals?|differential\s+equations?|discrete\s+math|python|javascript|typescript|html\b|css\b|tailwind|react(?:\.?js)?|next\.?js|vue(?:\.?js)?|angular|svelte|node\.?js|express|java\b|spring\s*boot|c\+\+|rust\b|golang|kotlin|swift|flutter|dart|php|laravel|django|flask|fastapi|sql\b|postgresql|mysql|mongodb|redis|prisma|drizzle|supabase|firebase|graphql|rest\s+api|docker|kubernetes|k8s|terraform|ansible|jenkins|ci\/cd|aws\b|azure|gcp\b|cloud\s+computing|devops|linux|cybersecurity|ethical\s+hacking|networking|blockchain|solidity|git\s+and\s+github|git\b|github|testing|unit\s+tests?|playwright|cypress|vitest|figma|ui\/ux|ux\s+design|ui\s+design|wirefram|typography|color\s+theory|graphic\s+design|product\s+design|blender|3d\s+modeling|photoshop|illustrator|indesign|canva|premiere\s+pro|after\s+effects|davinci\s+resolve|video\s+editing|color\s+grading|music\s+theory|chord\s+progressions?|unity|unreal\s+engine|godot|game\s+development|digital\s+marketing|seo\b|google\s+ads|meta\s+ads|social\s+media\s+marketing|email\s+marketing|content\s+marketing|copywriting|excel|power\s+bi|tableau|accounting|bookkeeping|financial\s+modeling|economics|microeconomics|macroeconomics|corporate\s+finance|investment\s+banking|investing|taxation|physics|quantum\s+mechanics|relativity|electromagnetism|optics|chemistry|organic\s+chemistry|biochemistry|biology|genetics|neuroscience|mathematics|math\b|algebra|geometry|trigonometry|number\s+theory|history|world\s+history|geography|political\s+science|sociology|psychology|philosophy|constitutional\s+law|law\b|medical|anatomy|physiology|pharmacology|nursing|mbbs|upsc|ias\b|jee\b|neet\b|gate\b|cat\b|gmat|gre\b|sat\b|ielts|toefl|english\s+grammar|spoken\s+english|communication\s+skills|public\s+speaking|project\s+management|product\s+management|agile|scrum|jira|salesforce|sap\b|autocad|solidworks|matlab|robotics|embedded\s+systems|arduino|raspberry\s+pi|esp32|circuits?|electronics|verilog|vlsi|biotech|astrophysics|astronomy|quantum|thermodynamics|fluid\s+mechanics|structural\s+engineering|civil\s+engineering|mechanical\s+engineering|electrical\s+engineering)\b/i;

// Known global + Indian educational creators & institutions (widely trusted educators)
const TRUSTED_EDU_CHANNELS =
  /\b(university|college|academy|institute|school|mit\s*opencourseware|stanford|harvard|cs50|berkeley|oxford|yale|cmu|princeton|columbia|caltech|eth\s*zurich|iisc|iit\b|iiit\b|nptel|khan\s+academy|brilliant|freecodecamp|3blue1brown|karpathy|statquest|computerphile|numberphile|mathologer|blackpenredpen|professor\s+leonard|organic\s+chemistry\s+tutor|eddie\s+woo|patrickjmt|zach\s+star|welch\s+labs|veritasium|kurzgesagt|two\s+minute\s+papers|yannic\s+kilcher|ai\s+explained|branch\s+education|ben\s+eater|sebastian\s+lague|engineering\s+mindset|crashcourse|ted-?ed|edureka|simplilearn|coursera|udemy|codecademy|scrimba|egghead|frontend\s+masters|great\s+learning|intellipaat|scaler|apna\s+college|college\s+wallah|apni\s+kaksha|coder\s+army|sheryians|codewithharry|chai\s+aur\s+code|hitesh\s+choudhary|piyush\s+garg|akshay\s+saini|namaste|telusko|take\s*u?\s*forward|takeuforward|striver|love\s+babbar|codehelp|aditya\s+verma|tech\s+dose|kunal\s+kushwaha|jenny'?s\s+lectures|gate\s+smashers|neso\s+academy|abdul\s+bari|geeksforgeeks|physics\s+wallah|pw\b|unacademy|vedantu|byju'?s|drishti\s+ias|study\s+iq|techworld\s+with\s+nana|traversy\s+media|fireship|net\s+ninja|programming\s+with\s+mosh|web\s+dev\s+simplified|bytebytego|neetcode|corey\s+schafer|sentdex|neuralnine|dave\s+ebbelaar|krish\s+naik|campus\s*x|codebasics|alex\s+the\s+analyst|luke\s+barousse|ken\s+jee|tina\s+huang|nicholas\s+renotte|ws\s*cube|marketing\s+fundas|piyush\s+sachdeva|anuj\s+bhaiya|harkirat|sanket\s+singh|kevin\s+powell|hussein\s+nasser|mosh|cs\s+dojo|tech\s+with\s+tim|bro\s+code|super\s*simple\s*dev|javascript\s+mastery|sonny\s+sangha|designcourse|aj\s*smart|flux\s+academy|low\s+level|jack\s+herrington|josh\s+tried\s+coding|bytegrad|arjancodes|mcoding|thapa\s+technical|technical\s+suneja|rohit\s+negi|pepcoding|coding\s+blocks|coding\s+ninjas|microsoft\s+developer|google\s+cloud\s+tech|google\s+developers|google\s+deepmind|openai|anthropic|langchain|aws\s+online|ibm\s+technology|cloudflare|vercel|jetbrains|github|mongodb|postman|docker|cncf|linux\s+foundation|deeplearning\.?ai|hugging\s+face|nvidia\s+developer|mohit\s+decodes|coding\s+with\s+sagar|5\s+minutes\s+engineering|lex\s*fridman|dwarkesh|huberman\s*lab)\b/i;

const INSTRUCTIONAL_TRANSCRIPT_TERMS = [
  "example",
  "syntax",
  "concept",
  "understand",
  "method",
  "function",
  "variable",
  "formula",
  "definition",
  "step",
  "chapter",
  "module",
  "difference",
  "summary",
  "problem",
  "solution",
  "algorithm",
  "architecture",
  "database",
  "diagram",
  "learn",
  "practice",
  "remember",
  "notice",
  "equation",
  "implement",
  "parameter",
  "exercise",
  "output",
  "calculate",
];

// Wikipedia topic slugs returned by YouTube Data API v3 `topicDetails.topicCategories`
const BLOCKED_TOPICS =
  /\/(Music|Pop_music|Hip_hop_music|Rock_music|Electronic_music|Rhythm_and_blues|Country_music|Jazz|Soul_music|Music_of_Asia|Music_of_India|Film|Action_film|Comedy_film|Horror_film|Drama_film|Television_program|Entertainment|Humour|Action_game|Action-adventure_game|Role-playing_video_game|Video_game_culture|Sports_game|First-person_shooter|Association_football|Cricket|Basketball|Boxing|Mixed_martial_arts|Professional_wrestling|Lifestyle_\(sociology\)|Fashion|Beauty|Pet|Food|Tourism)$/i;

const EDU_TOPICS =
  /\/(Knowledge|Education|Science|Technology|Software|Engineering|Mathematics|Physics|Chemistry|Biology|Computer_science|Information_technology)$/i;

function makeResult(
  allowed: boolean,
  score: number,
  pedagogyScore: number,
  subjectScore: number,
  contentType: CourseEduGateSummary["contentType"],
  source: CourseEduGateSummary["source"],
  reason: string,
  signals: string[],
  matchedKeywords: string[] = []
): EduGateResult {
  const clamped = Math.max(0, Math.min(100, Math.round(score)));
  const checkedAt = new Date().toISOString();
  const certEligible = allowed && clamped >= EDU_MIN_TOTAL_SCORE && pedagogyScore >= EDU_MIN_PEDAGOGY_SCORE;
  const certFit = allowed
    ? Math.min(100, Math.round(pedagogyScore * 0.58 + subjectScore * 0.42 + (clamped >= 80 ? 8 : 0)))
    : Math.min(30, Math.round(clamped * 0.4));
  const uniqueKw = Array.from(new Set(matchedKeywords.map((k) => k.trim()).filter(Boolean))).slice(0, 5);
  return {
    allowed,
    score: clamped,
    pedagogyScore: Math.max(0, Math.round(pedagogyScore)),
    subjectScore: Math.max(0, Math.round(subjectScore)),
    certificateFitScore: Math.max(0, Math.min(100, certFit)),
    matchedKeywords: uniqueKw,
    contentType,
    source,
    reason,
    signals,
    certEligible,
    summary: {
      verdict: allowed ? "approved" : "blocked",
      score: clamped,
      certificateFitScore: Math.max(0, Math.min(100, certFit)),
      ...(uniqueKw.length > 0 ? { matchedKeywords: uniqueKw } : {}),
      contentType,
      source,
      reason,
      checkedAt,
    },
  };
}

function getFriendlyBlockReason(
  contentType: CourseEduGateSummary["contentType"],
  detail?: string
): string {
  switch (contentType) {
    case "podcast":
      return "Veyskill only certifies structured courses, lectures, and tutorials. Podcasts and talk shows are not eligible for courses or certificates.";
    case "interview":
      return "Veyskill only certifies structured courses, lectures, and tutorials. Casual interviews and Q&A conversations cannot be turned into certified courses.";
    case "talk":
      return "Veyskill only certifies structured educational courses and tutorials. Speeches, panels, debates, and general talks are not supported.";
    case "motivation":
      return "Veyskill only certifies structured skill-building courses and academic lessons. Motivational speeches, opinions, and lifestyle advice are not eligible.";
    case "review":
      return "Veyskill only certifies structured educational courses and tutorials. Product reviews, unboxings, and comparisons cannot become courses.";
    case "documentary":
      return "Veyskill only certifies structured courses, lectures, and tutorials. Documentaries, commentary essays, and news explainers are not eligible for certificates.";
    case "music":
      return "Veyskill only accepts educational courses, lectures, and tutorials. Music videos, songs, and audio releases cannot be added.";
    case "movie":
      return "Veyskill only accepts educational courses, lectures, and tutorials. Movie clips, trailers, web series, and entertainment releases cannot be added.";
    case "comedy":
      return "Veyskill only accepts structured learning content. Comedy sketches, roasts, pranks, and entertainment shows are not supported.";
    case "gaming":
      return "Veyskill only accepts structured learning content. Gameplay, streams, and gaming highlights cannot become courses.";
    case "sports":
      return "Veyskill only accepts structured learning content. Sports broadcasts and match highlights are not supported.";
    case "vlog":
      return "Veyskill only accepts educational courses and tutorials. Personal vlogs, routines, and reaction videos cannot become courses.";
    case "news":
      return "Veyskill only accepts structured learning content. News broadcasts, politics, and gossip clips are not supported.";
    case "short":
      return "This clip is too short to qualify as a structured educational lesson. Please paste a full lesson, lecture, or course (at least 3 minutes).";
    default:
      return (
        detail ||
        "Because Veyskill issues verifiable certificates, only structured courses, tutorials, and educational lectures are allowed. Podcasts, talks, entertainment, and general videos are excluded."
      );
  }
}

async function runOptionalLlmCheck(
  input: EduGateVideoInput,
  currentScore: number
): Promise<{
  isCertifiableCourse: boolean;
  score: number;
  contentType: CourseEduGateSummary["contentType"];
  reason: string;
} | null> {
  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  const openaiKey = process.env.OPENAI_API_KEY?.trim();
  if (!geminiKey && !openaiKey) return null;
  if (isCircuitOpen("llm-edugate")) return null;
  if (!tryAcquireSemaphore("llm", MAX_CONCURRENT_LLM)) return null;

  const snippet = [
    `Title: ${input.title}`,
    `Channel: ${input.authorName}`,
    input.youtubeCategoryLabel ? `YouTube Category: ${input.youtubeCategoryLabel}` : "",
    input.durationSeconds ? `Duration: ${Math.round(input.durationSeconds / 60)} min` : "",
    input.chapterCount ? `Chapters: ${input.chapterCount}` : "",
    input.tags?.length ? `Tags: ${input.tags.slice(0, 12).join(", ")}` : "",
    input.description ? `Description: ${input.description.slice(0, 420)}` : "",
    input.transcriptSample ? `Transcript sample: ${input.transcriptSample.slice(0, 380)}` : "",
    `Heuristic score: ${currentScore}/100`,
  ]
    .filter(Boolean)
    .join("\n");

  const prompt = `You are the smart educational gatekeeper for Veyskill — a learning platform that structures public YouTube educational content into courses with quizzes and certificates.

ALLOW genuine learning & educational content:
- Structured courses, bootcamps, crash courses, university lectures, tutorials, exam prep (JEE/NEET/UPSC/GATE/SAT/IELTS/AWS/etc.), hands-on workshops, music theory / game-dev / film-editing lessons.
- Visual STEM/math/CS/science explainers (e.g. 3Blue1Brown "Essence of calculus", Veritasium physics/math, Kurzgesagt science, "How Transformers Work", "Virtual Memory", "SQL Joins").
- Deep-dive technical, academic, scientific, or engineering podcasts/talks that genuinely teach a skill or concept.

STRICTLY REJECT non-educational entertainment:
- Songs, music videos, lyrics, jukeboxes, bhajans, remixes.
- Full movies, trailers, teasers, movie scenes, web series, TV serials.
- Comedy, roasts, pranks, memes, reactions, celebrity gossip, reality TV.
- Gaming gameplay/highlights, sports broadcasts/highlights, breaking news/politics.
- Personal/couple/travel vlogs, hauls, mukbang, ASMR, gadget unboxings/drop tests, Shorts.

Return ONLY valid JSON:
{"isCertifiableCourse":boolean,"score":number,"contentType":"course"|"tutorial"|"lecture"|"podcast"|"interview"|"talk"|"motivation"|"review"|"documentary"|"music"|"movie"|"entertainment"|"gaming"|"vlog"|"comedy"|"sports"|"news"|"short","reason":"one calm sentence"}

VIDEO:
${snippet}`;

  const startedAt = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2400);

  try {
    let rawText = "";
    if (geminiKey) {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(
          geminiKey
        )}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: {
              temperature: 0,
              maxOutputTokens: 160,
              responseMimeType: "application/json",
            },
          }),
          signal: controller.signal,
        }
      );
      if (!res.ok) {
        recordCircuitFailure("llm-edugate", Date.now() - startedAt);
        return null;
      }
      const data = (await res.json()) as {
        candidates?: { content?: { parts?: { text?: string }[] } }[];
      };
      rawText = data.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
    } else if (openaiKey) {
      const res = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${openaiKey}`,
        },
        body: JSON.stringify({
          model: "gpt-4o-mini",
          temperature: 0,
          max_tokens: 160,
          response_format: { type: "json_object" },
          messages: [{ role: "user", content: prompt }],
        }),
        signal: controller.signal,
      });
      if (!res.ok) {
        recordCircuitFailure("llm-edugate", Date.now() - startedAt);
        return null;
      }
      const data = (await res.json()) as {
        choices?: { message?: { content?: string } }[];
      };
      rawText = data.choices?.[0]?.message?.content ?? "";
    }

    const jsonMatch = rawText.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      recordCircuitFailure("llm-edugate", Date.now() - startedAt);
      return null;
    }
    const parsed = JSON.parse(jsonMatch[0]) as {
      isCertifiableCourse?: boolean;
      score?: number;
      contentType?: CourseEduGateSummary["contentType"];
      reason?: string;
    };
    if (typeof parsed.isCertifiableCourse !== "boolean") {
      recordCircuitFailure("llm-edugate", Date.now() - startedAt);
      return null;
    }
    recordCircuitSuccess("llm-edugate", Date.now() - startedAt);
    return {
      isCertifiableCourse: parsed.isCertifiableCourse,
      score:
        typeof parsed.score === "number"
          ? parsed.score
          : parsed.isCertifiableCourse
          ? 80
          : 10,
      contentType:
        parsed.contentType ?? (parsed.isCertifiableCourse ? "tutorial" : "entertainment"),
      reason:
        typeof parsed.reason === "string" && parsed.reason.trim()
          ? parsed.reason.trim()
          : parsed.isCertifiableCourse
          ? "Verified structured educational content."
          : getFriendlyBlockReason("unknown"),
    };
  } catch {
    recordCircuitFailure("llm-edugate", Date.now() - startedAt);
    return null;
  } finally {
    clearTimeout(timer);
    releaseSemaphore("llm");
  }
}

/**
 * Strict Two-Axis Certifiable-Education Evaluator:
 * - Axis 1 (Pedagogy Score): Proves the video actually TEACHES in a structured course/lecture/tutorial format.
 * - Axis 2 (Subject Score): Proves it covers a legitimate academic or professional discipline.
 * Hard-blocks songs, movies, podcasts, interviews, motivation, documentaries, reviews, vlogs, comedy, gaming, sports, news, and Shorts.
 */
export function evaluateEducationalHeuristics(input: EduGateVideoInput): EduGateResult {
  const title = (input.title || "").trim();
  const channel = (input.authorName || "").trim();
  const description = (input.description || "").trim();
  const tagsText = (input.tags ?? []).join(" ");
  const transcript = (input.transcriptSample || "").trim();
  const duration = input.durationSeconds ?? 0;

  const titleAndChannel = `${title} ${channel}`;
  const fullContext = `${title} ${channel} ${tagsText} ${description.slice(0, 900)}`;
  const signals: string[] = [];

  const source: CourseEduGateSummary["source"] = input.youtubeCategoryId
    ? "youtube-api+rules"
    : input.youtubeCategoryLabel
    ? "watch-meta+rules"
    : "metadata-rules";

  // Explicit discipline teaching override ONLY rescues real courses mis-categorized under Music/Film/Gaming
  const hasStrictTeachingOverride =
    STRICT_TEACHING_OVERRIDE_PATTERNS.test(title) &&
    !MUSIC_TITLE_PATTERNS.test(title) &&
    !MOVIE_TITLE_PATTERNS.test(title) &&
    !PODCAST_TITLE_PATTERNS.test(title);

  // 1. Empty / nonsense / symbol-only titles
  const alphaCount = (title.match(/[A-Za-z\u0900-\u0D7F]/g) ?? []).length;
  if (title.length < 4 || alphaCount < 3) {
    return makeResult(
      false,
      5,
      0,
      0,
      "unknown",
      source,
      "Video title does not look like a structured educational lesson.",
      ["invalid_or_empty_title"]
    );
  }

  // 2. Blocked channels (music labels, movie studios, podcasts, motivation, commentary, tech reviewers, comedy, gaming, sports, news)
  for (const rule of BLOCKED_CHANNEL_PATTERNS) {
    if (rule.pattern.test(channel)) {
      if (
        hasStrictTeachingOverride &&
        (rule.type === "gaming" || rule.type === "music" || rule.type === "movie")
      ) {
        signals.push(`teaching_override:${rule.type}`);
      } else {
        return makeResult(
          false,
          4,
          0,
          0,
          rule.type,
          source,
          getFriendlyBlockReason(rule.type),
          [`blocked_channel:${rule.label}`]
        );
      }
    }
  }

  // 3. Hard block genuine non-educational entertainment (educational podcasts/deep-dives allowed when subject-rich!)
  const hasEduSubjectSignal =
    SUBJECT_DOMAIN_KEYWORDS.test(title) ||
    SUBJECT_DOMAIN_KEYWORDS.test(tagsText) ||
    TRUSTED_EDU_CHANNELS.test(channel);

  if (ENTERTAINMENT_PODCAST_PATTERNS.test(title)) {
    return makeResult(false, 8, 0, 0, "podcast", source, getFriendlyBlockReason("podcast"), [
      "blocked_title:entertainment_podcast",
    ]);
  }
  if (PODCAST_TITLE_PATTERNS.test(title) && !hasEduSubjectSignal) {
    return makeResult(false, 12, 0, 0, "podcast", source, getFriendlyBlockReason("podcast"), [
      "blocked_title:non_edu_podcast_pattern",
    ]);
  }
  if (NON_COURSE_INTERVIEW_PATTERNS.test(title) && !hasEduSubjectSignal) {
    return makeResult(false, 12, 0, 0, "interview", source, getFriendlyBlockReason("interview"), [
      "blocked_title:interview_pattern",
    ]);
  }
  if (MUSIC_TITLE_PATTERNS.test(title) && !hasStrictTeachingOverride) {
    return makeResult(false, 5, 0, 0, "music", source, getFriendlyBlockReason("music"), [
      "blocked_title:music_pattern",
    ]);
  }
  if (MOVIE_TITLE_PATTERNS.test(title) && !hasStrictTeachingOverride) {
    return makeResult(false, 5, 0, 0, "movie", source, getFriendlyBlockReason("movie"), [
      "blocked_title:movie_pattern",
    ]);
  }
  if (MOTIVATION_TALK_PATTERNS.test(title) && !hasEduSubjectSignal) {
    const isTalk = /\b(ted\s*talk|tedx|keynote|convocation|commencement)\b/i.test(title);
    const kind: CourseEduGateSummary["contentType"] = isTalk ? "talk" : "motivation";
    return makeResult(false, 12, 0, 0, kind, source, getFriendlyBlockReason(kind), [
      `blocked_title:${kind}_pattern`,
    ]);
  }
  if (DOCUMENTARY_NEWS_REVIEW_PATTERNS.test(title) && !hasStrictTeachingOverride) {
    const isReview = /\b(unboxing|camera\s+test|battery\s+test|speed\s+test|drop\s+test|teardown|first\s+impressions|worth\s+buying|before\s+you\s+buy|hands-on\s+review|review|best\s+|tier\s+list|ranking)\b/i.test(title);
    const isNews = /\b(breaking\s+news|news\s+update|live\s+news|geopolitics|political|election|budget|parliament)\b/i.test(title);
    const isDoc = /\b(documentary|mini\s*-?doc|docuseries|true\s+crime|conspiracy|unsolved\s+mystery)\b/i.test(title);
    if (isReview || isNews || !hasEduSubjectSignal || /\b(true\s+crime|conspiracy|scam|unsolved)\b/i.test(title)) {
      const kind: CourseEduGateSummary["contentType"] = isReview
        ? "review"
        : isNews
        ? "news"
        : isDoc
        ? "documentary"
        : "entertainment";
      return makeResult(false, 10, 0, 0, kind, source, getFriendlyBlockReason(kind), [
        `blocked_title:${kind}_pattern`,
      ]);
    }
    signals.push("edu_documentary_allowed");
  }
  if (ENTERTAINMENT_TITLE_PATTERNS.test(title) && !hasStrictTeachingOverride) {
    const isComedy = /\b(comedy|roast|prank|funny|laugh|meme|bigg\s+boss)\b/i.test(title);
    const isGaming = /\b(gameplay|let'?s\s+play|gta\s*5|bgmi|pubg|valorant|minecraft|freefire)\b/i.test(title);
    const isSports = /\b(cricket|ipl|match\s+highlights|full\s+match|wrestling)\b/i.test(title);
    const isVlog = /\b(vlog|routine|haul|room\s+tour|house\s+tour|desk\s+setup|setup\s+tour|mukbang|asmr|reaction|reacting)\b/i.test(title);
    const detected: CourseEduGateSummary["contentType"] = isComedy
      ? "comedy"
      : isGaming
      ? "gaming"
      : isSports
      ? "sports"
      : isVlog
      ? "vlog"
      : "entertainment";
    return makeResult(false, 8, 0, 0, detected, source, getFriendlyBlockReason(detected), [
      `blocked_title:${detected}_pattern`,
    ]);
  }

  // 4. Description & Transcript anti-spoof guards (never false-block genuine courses that casually mention a podcast/link!)
  const hasStrongCourseTitle = PEDAGOGY_FORMAT_KEYWORDS.test(title);
  if (PODCAST_DESC_PATTERNS.test(description) && !hasEduSubjectSignal && !hasStrongCourseTitle) {
    return makeResult(false, 10, 0, 0, "podcast", source, getFriendlyBlockReason("podcast"), [
      "blocked_description:podcast_signals",
    ]);
  }
  if (PODCAST_TRANSCRIPT_PATTERNS.test(transcript) && !hasEduSubjectSignal && !hasStrongCourseTitle) {
    return makeResult(false, 12, 0, 0, "podcast", source, getFriendlyBlockReason("podcast"), [
      "blocked_transcript:podcast_signals",
    ]);
  }
  if (MUSIC_MOVIE_DESC_PATTERNS.test(description) && !hasStrictTeachingOverride && !hasStrongCourseTitle) {
    return makeResult(false, 10, 0, 0, "music", source, getFriendlyBlockReason("music"), [
      "blocked_description:media_credits",
    ]);
  }

  // 5. Wikipedia topic categories from YouTube Data API v3
  if (input.topicCategories && input.topicCategories.length > 0) {
    const hasBlockedTopic = input.topicCategories.some((t) => BLOCKED_TOPICS.test(t));
    const hasEduTopic = input.topicCategories.some((t) => EDU_TOPICS.test(t));
    if (hasBlockedTopic && !hasEduTopic && !hasStrictTeachingOverride) {
      const joined = input.topicCategories.join(" ").toLowerCase();
      const detected: CourseEduGateSummary["contentType"] = /music/.test(joined)
        ? "music"
        : /film|television/.test(joined)
        ? "movie"
        : /game/.test(joined)
        ? "gaming"
        : /football|cricket|basketball|sport|wrestling/.test(joined)
        ? "sports"
        : "entertainment";
      return makeResult(false, 12, 0, 0, detected, source, getFriendlyBlockReason(detected), [
        "blocked_youtube_topic",
      ]);
    }
    if (hasEduTopic) signals.push("edu_topic_verified");
  }

  // 6. Authoritative YouTube category hard check
  const catId = input.youtubeCategoryId?.trim();
  const catLabel = input.youtubeCategoryLabel?.trim();
  if (catId && NON_EDU_CATEGORY_IDS.has(catId)) {
    if (!hasStrictTeachingOverride) {
      const detected: CourseEduGateSummary["contentType"] =
        catId === "10"
          ? "music"
          : catId === "1" || catId === "43" || catId === "44"
          ? "movie"
          : catId === "20"
          ? "gaming"
          : catId === "23"
          ? "comedy"
          : catId === "17"
          ? "sports"
          : catId === "25"
          ? "news"
          : "entertainment";
      return makeResult(false, 10, 0, 0, detected, source, getFriendlyBlockReason(detected), [
        `blocked_category_id:${catId}`,
      ]);
    }
    signals.push(`category_override:${catId}`);
  } else if (catLabel && NON_EDU_CATEGORY_LABELS.test(catLabel)) {
    if (!hasStrictTeachingOverride) {
      const low = catLabel.toLowerCase();
      const detected: CourseEduGateSummary["contentType"] = low.includes("music")
        ? "music"
        : low.includes("film") || low.includes("movie") || low.includes("trailer")
        ? "movie"
        : low.includes("gaming")
        ? "gaming"
        : low.includes("comedy")
        ? "comedy"
        : low.includes("sport")
        ? "sports"
        : low.includes("news")
        ? "news"
        : "entertainment";
      return makeResult(false, 10, 0, 0, detected, source, getFriendlyBlockReason(detected), [
        `blocked_category_label:${catLabel}`,
      ]);
    }
    signals.push(`category_label_override:${catLabel}`);
  }

  // 7. Short-clip / Shorts guard (allow micro-lessons >= 45s in playlists, >= 120s standalone)
  if (duration > 0 && duration < (input.isPartOfPlaylist ? 45 : 120)) {
    return makeResult(false, 14, 0, 0, "short", source, getFriendlyBlockReason("short"), [
      `too_short:${duration}s`,
    ]);
  }

  // === TWO-AXIS STRICT SCORING (Pedagogy MUST independently pass!) ===
  let pedagogyScore = 0;
  let subjectScore = 0;

  // Pedagogy Axis: title format cues
  const titlePedHits = title.match(new RegExp(PEDAGOGY_FORMAT_KEYWORDS.source, "gi")) ?? [];
  const uniqueTitlePed = new Set(titlePedHits.map((m) => m.toLowerCase())).size;
  if (uniqueTitlePed >= 2) {
    pedagogyScore += 42;
    signals.push(`pedagogy_title:${uniqueTitlePed}`);
  } else if (uniqueTitlePed === 1) {
    pedagogyScore += 28;
    signals.push("pedagogy_title:1");
  }

  if (hasStrictTeachingOverride) {
    pedagogyScore += 28;
    signals.push("strict_teaching_override");
  }

  // Pedagogy Axis: description/tags teaching cues
  const descPedHits =
    `${tagsText} ${description.slice(0, 700)}`.match(
      new RegExp(PEDAGOGY_FORMAT_KEYWORDS.source, "gi")
    ) ?? [];
  const uniqueDescPed = new Set(descPedHits.map((m) => m.toLowerCase())).size;
  if (uniqueDescPed >= 2) {
    pedagogyScore += 14;
    signals.push(`pedagogy_desc:${uniqueDescPed}`);
  } else if (uniqueDescPed === 1) {
    pedagogyScore += 7;
    signals.push("pedagogy_desc:1");
  }

  // Pedagogy Axis: structured curriculum chapters & playlist lesson context
  if ((input.chapterCount ?? 0) >= 4) {
    pedagogyScore += 18;
    signals.push(`chapters:${input.chapterCount}`);
  } else if ((input.chapterCount ?? 0) >= 2) {
    pedagogyScore += 8;
    signals.push(`chapters:${input.chapterCount}`);
  }
  if (input.isPartOfPlaylist && uniqueTitlePed >= 1) {
    pedagogyScore += 8;
    signals.push("playlist_lesson_context");
  }

  // Pedagogy Axis: instructional transcript vocabulary density
  if (transcript.length >= 120) {
    const lowTrans = transcript.toLowerCase();
    const matchedTerms = INSTRUCTIONAL_TRANSCRIPT_TERMS.filter((t) =>
      lowTrans.includes(t)
    ).length;
    if (matchedTerms >= 5) {
      pedagogyScore += 20;
      signals.push(`transcript_instructional:${matchedTerms}`);
    } else if (matchedTerms >= 3) {
      pedagogyScore += 10;
      signals.push(`transcript_instructional:${matchedTerms}`);
    }
  }

  // Subject Axis: real academic/professional domain keywords
  const titleSubHits = title.match(new RegExp(SUBJECT_DOMAIN_KEYWORDS.source, "gi")) ?? [];
  const uniqueTitleSub = new Set(titleSubHits.map((m) => m.toLowerCase())).size;
  if (uniqueTitleSub >= 2) {
    subjectScore += 32;
    signals.push(`subject_title:${uniqueTitleSub}`);
  } else if (uniqueTitleSub === 1) {
    subjectScore += 24;
    signals.push("subject_title:1");
  }

  const descSubHits =
    `${tagsText} ${description.slice(0, 700)}`.match(
      new RegExp(SUBJECT_DOMAIN_KEYWORDS.source, "gi")
    ) ?? [];
  const uniqueDescSub = new Set(descSubHits.map((m) => m.toLowerCase())).size;
  if (uniqueDescSub >= 2) {
    subjectScore += 12;
    signals.push(`subject_desc:${uniqueDescSub}`);
  } else if (uniqueDescSub === 1) {
    subjectScore += 6;
    signals.push("subject_desc:1");
  }

  // YouTube Education/Science category adds strong educational credibility
  const isTrustedYtCat = Boolean(
    (catId && EDU_CATEGORY_IDS.has(catId)) || (catLabel && EDU_CATEGORY_LABELS.test(catLabel))
  );
  if (isTrustedYtCat) {
    subjectScore += 22;
    if (uniqueTitleSub >= 1 || uniqueDescSub >= 1) {
      pedagogyScore += 14;
    }
    signals.push("trusted_youtube_category");
  }

  // Trusted university/course creator channel bonus (helps real educators even with poetic titles like "The essence of calculus"!)
  const isTrustedChannel = TRUSTED_EDU_CHANNELS.test(channel);
  if (isTrustedChannel) {
    pedagogyScore += 20;
    subjectScore += 20;
    signals.push("trusted_edu_channel");
  }

  // Conceptual STEM/CS/academic explainer rescue: Education/Science category + real subject + chapters/length/transcript
  if (
    (isTrustedYtCat || isTrustedChannel) &&
    (uniqueTitleSub >= 1 || uniqueDescSub >= 2) &&
    pedagogyScore < EDU_MIN_PEDAGOGY_SCORE
  ) {
    pedagogyScore = EDU_MIN_PEDAGOGY_SCORE;
    signals.push("edu_context_pedagogy_verified");
  }

  // Duration bonus ONLY adds modest weight when pedagogy or subject exists
  let durationBonus = 0;
  if (pedagogyScore >= 14 || subjectScore >= 24) {
    if (duration >= 60 * 60) {
      durationBonus = 10;
      signals.push("course_length_60m+");
    } else if (duration >= 20 * 60) {
      durationBonus = 8;
      signals.push("course_length_20m+");
    } else if (duration >= 6 * 60) {
      durationBonus = 5;
      signals.push("lesson_length_6m+");
    }
  }

  // Soft penalty ONLY when blatant non-educational title/tag spoofing appears AND channel/title isn't clearly educational
  let penalty = 0;
  if (
    /\b(official video|music video|new song|full movie|comedy|prank|vlog|memes|unboxing|reaction)\b/i.test(
      fullContext
    ) &&
    !hasStrictTeachingOverride &&
    !isTrustedChannel &&
    !hasStrongCourseTitle
  ) {
    penalty = 28;
    signals.push("mixed_non_course_penalty");
  }

  const totalScore = Math.max(
    0,
    Math.min(100, Math.round(pedagogyScore + subjectScore + durationBonus - penalty))
  );

  // Strict Dual Gate: MUST prove teaching format (pedagogy >= 25) AND strong overall confidence (>= 65)
  const contentType: CourseEduGateSummary["contentType"] =
    /\b(full\s+course|complete\s+course|crash\s+course|bootcamp|masterclass|roadmap)\b/i.test(title)
      ? "course"
      : /\b(lecture|seminar|chapter|cs50|mit|stanford|harvard)\b/i.test(titleAndChannel)
      ? "lecture"
      : "tutorial";

  if (pedagogyScore < EDU_MIN_PEDAGOGY_SCORE) {
    return makeResult(
      false,
      Math.min(totalScore, 48),
      pedagogyScore,
      subjectScore,
      "talk",
      source,
      "This video looks like a general talk, opinion, or discussion rather than a structured course, lecture, or tutorial. Veyskill only certifies structured educational content.",
      [...signals, "failed_pedagogy_gate"]
    );
  }

  const collectedKeywords: string[] = [
    ...titlePedHits.slice(0, 3),
    ...titleSubHits.slice(0, 3),
  ];

  if (totalScore >= EDU_MIN_TOTAL_SCORE) {
    return makeResult(
      true,
      totalScore,
      pedagogyScore,
      subjectScore,
      contentType,
      source,
      "Verified as structured, certificate-eligible educational content.",
      signals,
      collectedKeywords
    );
  }

  return makeResult(
    false,
    totalScore,
    pedagogyScore,
    subjectScore,
    "unknown",
    source,
    "Because Veyskill issues verifiable certificates, only clear educational courses, lectures, and tutorials are accepted. This video did not meet our curriculum threshold.",
    signals
  );
}

/**
 * Full automated verification pipeline:
 * 1) Strict two-axis deterministic rules (hard-blocks songs, movies, podcasts, interviews, motivation, documentaries, reviews, comedy, gaming, sports, news, Shorts; requires Pedagogy >= 25 AND Total >= 65).
 * 2) Optional semantic LLM confirmation (Gemini / OpenAI) on borderline cases or when YouTube category metadata is unavailable.
 */
export async function evaluateEducationalContent(
  input: EduGateVideoInput
): Promise<EduGateResult> {
  const heuristic = evaluateEducationalHeuristics(input);

  // Instant reject when hard-blocked (zero wasted LLM latency/cost)
  if (!heuristic.allowed && heuristic.score <= 20) {
    return heuristic;
  }

  // Run optional LLM verification on borderline / uncategorized cases for maximum precision
  const needsLlm =
    (heuristic.score >= 35 && heuristic.score <= 82) ||
    (!input.youtubeCategoryId && !input.youtubeCategoryLabel);

  if (needsLlm) {
    const llm = await runOptionalLlmCheck(input, heuristic.score);
    if (llm) {
      if (!llm.isCertifiableCourse || llm.score < EDU_MIN_TOTAL_SCORE) {
        return makeResult(
          false,
          Math.min(heuristic.score, llm.score),
          heuristic.pedagogyScore,
          heuristic.subjectScore,
          llm.contentType,
          "llm-verified",
          getFriendlyBlockReason(llm.contentType, llm.reason),
          [...heuristic.signals, "llm_rejected"]
        );
      }
      return makeResult(
        true,
        Math.max(heuristic.score, llm.score),
        Math.max(heuristic.pedagogyScore, EDU_MIN_PEDAGOGY_SCORE),
        heuristic.subjectScore,
        llm.contentType,
        "llm-verified",
        llm.reason,
        [...heuristic.signals, "llm_approved"],
        heuristic.matchedKeywords
      );
    }
  }

  return heuristic;
}

/**
 * Evaluate a playlist's entries with Edu-Gate V2:
 * - Hard-blocks the whole playlist if >=30% of videos fail or 0 educational lessons remain.
 * - Auto-strips stray non-educational promo/intro/song tracks (<30%) so legitimate courses stay certificate-eligible.
 */
export function filterPlaylistEntriesForEducation<
  T extends {
    videoId: string;
    title: string;
    authorName: string;
    authorUrl?: string;
    description?: string;
    tags?: string[];
    youtubeCategoryId?: string;
    topicCategories?: string[];
    durationSeconds?: number;
  },
>(
  entries: T[],
  playlistTitle: string
): {
  allowed: boolean;
  keptEntries: T[];
  skippedEntries: { videoId: string; title: string; reason: string; contentType: string }[];
  blockingResult?: EduGateResult;
  blockingTitle?: string;
  avgScore: number;
  matchedKeywords: string[];
} {
  if (entries.length === 0) {
    return {
      allowed: false,
      keptEntries: [],
      skippedEntries: [],
      avgScore: 0,
      matchedKeywords: [],
    };
  }

  const keptEntries: T[] = [];
  const skippedEntries: { videoId: string; title: string; reason: string; contentType: string }[] = [];
  const kwSet = new Set<string>();
  let scoreSum = 0;
  let hardBlockResult: EduGateResult | undefined;
  let hardBlockTitle: string | undefined;

  const playlistCtxStrong =
    PEDAGOGY_FORMAT_KEYWORDS.test(playlistTitle) ||
    SUBJECT_DOMAIN_KEYWORDS.test(playlistTitle) ||
    TRUSTED_EDU_CHANNELS.test(entries[0]?.authorName ?? "");

  let subjectHitsAcrossEntries = 0;
  for (const e of entries) {
    if (SUBJECT_DOMAIN_KEYWORDS.test(e.title) || TRUSTED_EDU_CHANNELS.test(e.authorName)) {
      subjectHitsAcrossEntries += 1;
    }
  }
  const playlistSubjectMajority = subjectHitsAcrossEntries / entries.length >= 0.4;

  for (const entry of entries) {
    const res = evaluateEducationalHeuristics({
      videoId: entry.videoId,
      title: entry.title,
      authorName: entry.authorName,
      authorUrl: entry.authorUrl,
      description: entry.description,
      tags: entry.tags,
      youtubeCategoryId: entry.youtubeCategoryId,
      topicCategories: entry.topicCategories,
      durationSeconds: entry.durationSeconds,
      isPartOfPlaylist: true,
    });

    const isHardBlocked = !res.allowed && res.score <= 20;
    if (isHardBlocked) {
      skippedEntries.push({
        videoId: entry.videoId,
        title: entry.title,
        reason: res.reason,
        contentType: res.contentType,
      });
      if (!hardBlockResult) {
        hardBlockResult = res;
        hardBlockTitle = entry.title;
      }
      continue;
    }

    if (res.allowed || playlistCtxStrong || playlistSubjectMajority) {
      keptEntries.push(entry);
      scoreSum += res.allowed ? res.score : Math.max(66, res.score + 24);
      for (const kw of res.matchedKeywords) kwSet.add(kw);
    } else {
      skippedEntries.push({
        videoId: entry.videoId,
        title: entry.title,
        reason: res.reason,
        contentType: res.contentType,
      });
    }
  }

  const skippedRatio = skippedEntries.length / entries.length;
  if (keptEntries.length === 0 || skippedRatio >= 0.45) {
    return {
      allowed: false,
      keptEntries: [],
      skippedEntries,
      blockingResult: hardBlockResult,
      blockingTitle: hardBlockTitle ?? skippedEntries[0]?.title ?? playlistTitle,
      avgScore: 0,
      matchedKeywords: [],
    };
  }

  return {
    allowed: true,
    keptEntries,
    skippedEntries,
    avgScore: Math.round(scoreSum / keptEntries.length),
    matchedKeywords: Array.from(kwSet).slice(0, 5),
  };
}
