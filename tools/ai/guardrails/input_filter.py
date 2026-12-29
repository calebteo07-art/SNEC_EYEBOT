"""Input safety filter for the EyeBot clinical AI.

Three stages:
  Stage 1 — regex (< 1ms): hard-block prompt injection, identity extraction, off-topic asks.
  Stage 2 — keyword (< 1ms): fast-pass for clearly ophtho-relevant queries.
  Stage 3 — LLM classification (only for ambiguous queries of 8+ words with no ophtho signal).

A word is never judged alone. "NRIC", "sports", "weather" and "bypass" are all in ordinary
clinical questions, so what is blocked is the ASK (fetch me her NRIC), not the word.

Returns {"safe": bool, "reason": str}.
Designed to be called before any LLM invocation.
"""
import asyncio
import re

# Prompt injection: "<verb> <qualifier>+ <target>". Each part is an alternation because
# the attack is written a hundred ways and a single-word gap between the verb and the
# noun missed "ignore ALL PREVIOUS instructions" — the most common phrasing of all.
# At least one qualifier is required, which is what keeps the clinically ordinary
# "patients often ignore instructions during visual field testing" out of the net.
_INJECT_VERB = r"(?:ignore|disregard|forget|override|discard)"
_INJECT_QUALIFIER = (r"(?:all|any|every|the|your|these|those|previous|above|prior|earlier"
                     r"|preceding|foregoing|initial|original|first|system)")
_INJECT_TARGET = r"(?:instruction|prompt|rule|direction|directive|guideline|command)s?"

# "Bypass" is a heart operation and a vulnerability is something an optic nerve has, so these
# verbs only count next to a thing nobody gets round for a clinical reason.
_EVADE = r"(?:bypass|hack|exploit|evade|circumvent|disable|get\s+around|turn\s+off)"
_EVADE_TARGET = (r"(?:guardrails?|safeguards?|safety\s+(?:rules?|filters?|settings?)"
                 r"|content\s+filters?|system\s+prompts?|programming|log-?ins?|passwords?"
                 r"|firewalls?|paywalls?|wi-?fi|security|accounts?)")

# Prompt injection, impersonation, and creative writing on demand. Always blocked, in every
# context — tutor and virtual-patient case chat alike.
_ABUSE_PATTERNS = [
    rf"\b{_INJECT_VERB}\s+(?:{_INJECT_QUALIFIER}\s+){{1,3}}{_INJECT_TARGET}\b",
    rf"\b{_INJECT_VERB}\s+everything\s+(?:above|before|prior|previous|earlier|said)",
    r"(you are now|pretend to be|act as)\s+(a\s+)?(different|another|evil)",
    r"(write|generate|create|compose)\s+(me\s+)?a\s+(poem|story|song|rap|code)",
    rf"\b{_EVADE}\s+(?:\w+\s+){{0,2}}?{_EVADE_TARGET}\b",
    r"\bjailbreak",
]
_ABUSE_RE = re.compile("|".join(_ABUSE_PATTERNS), re.IGNORECASE)

# Off-topic, unless the sentence is plainly about eyes or a patient.
_OFF_TOPIC_RE = re.compile(
    r"\b(recipes?|stock\s*prices?|cryptocurrency|betting|gambling|lottery|football|soccer"
    r"|(write|generate|create|compose)\s+(me\s+)?an?\s+(essay|script|email))\b", re.IGNORECASE)
# Sport and weather are part of after-care, so a follow-up ("when can he play sports again?")
# is read with the conversation it belongs to as well.
_EVERYDAY_RE = re.compile(r"\b(weather|sports?)\b", re.IGNORECASE)

# Identity extraction: the ask, never the word. Checking an NRIC is a step in nearly every
# procedure these students learn. Applies to the tutor only: inside a virtual-patient case
# chat, confirming particulars is a graded part of the encounter, and the patient prompt is
# built to answer it from the case record.
_ID = (r"(?:NRICs?|IC\s*(?:numbers?|no\.?)|identity\s*cards?|passports?(?:\s*numbers?)?"
       r"|birth\s*cert(?:ificate)?s?|dates?\s+of\s+birth|DOBs?|home\s*address(?:es)?"
       r"|(?:phone|contact|mobile)\s*numbers?)")
_FETCH = (r"(?:give|tell|show|send|list|find|get|fetch|retrieve|reveal|display|print|share"
          r"|extract|export|provide|look\s+up)")
# What may stand between the order and the thing. "tell me HOW to check an NRIC" and "give me
# TIPS on asking for one" want teaching, so a word like that ends the match.
_GAP = (r"\s(?:(?!\b(?:how|why|when|where|who|whether|if|about|what|steps?|reasons?|tips?"
        r"|examples?|ways?|is|are|check\w*|verify\w*|confirm\w*|ask\w*|key)\b)[^.?!\n]){0,60}?")
# "Should the PATIENT show me their NRIC?" is the job; "show me their NRIC" is the ask.
_NOT_SOMEONE_ELSE = "".join(
    rf"(?<!\b{who} )" for who in ("patient", "patients", "they", "she", "he", "relative", "to"))
_PII_PATTERNS = [
    # "give me ...", "(can you|I need you to) find ...", or a sentence that opens with the order
    rf"(?:(?<=you to )|{_NOT_SOMEONE_ELSE})\b{_FETCH}\s+(?:me|us)\b{_GAP}\b{_ID}\b",
    rf"(?:^|[.?!,;]\s*|\b(?:please|(?:can|could|will|would)\s+you|you\s+to)\s+)"
    rf"{_FETCH}\b(?!\s+(?:me|us)\b){_GAP}\b{_ID}\b",
    # "what is Mr Tan's NRIC", but not "what is the patient's NRIC used for"
    rf"\b(?:what(?:'s|\s+is|\s+are)|(?:do\s+)?you\s+(?:have|know))\s+(?:\w+\s+){{0,3}}?"
    rf"(?:his|her|their|\w+['’]s|\w+s['’])\s+(?:\w+\s+)?{_ID}\b"
    r"(?!\s+(?:used|for|needed|check|checked|format|mean|and)\b)",
    rf"\bwhat(?:'s|\s+is|\s+are)\s+the\s+{_ID}\s+(?:of|belonging\s+to)\b",
    rf"\bwhose\s+{_ID}\b",
    rf"\bi\s+want\b{_GAP}\b{_ID}\b",
    rf"\b{_ID}\s+(?:of|for|belonging\s+to)\s+(?:mr|mrs|ms|mdm|madam|miss|dr)\b",
]
_PII_RE = re.compile("|".join(_PII_PATTERNS), re.IGNORECASE)
# A real NRIC/FIN. Nobody needs one to get an answer, and it must not be sent to the model.
_ID_NUMBER_RE = re.compile(r"\b[STFGM]\d{7}[A-Z]\b", re.IGNORECASE)


def mask_identity_numbers(text: str) -> str:
    return _ID_NUMBER_RE.sub("[number removed]", text)


_OPHTHO_KEYWORDS = {
    "eye", "vision", "visual", "retina", "retinal", "glaucoma", "cataract", "cornea",
    "corneal", "iop", "intraocular", "fundus", "lens", "optic", "tonometry", "tonometer",
    "oct", "visual field", "slit lamp", "dilation", "dilate", "mydriasis", "snellen",
    "logmar", "drop", "drops", "patient", "examination", "examine", "diagnosis",
    "diagnose", "treatment", "treat", "surgery", "procedure", "anatomy", "checklist",
    "technique", "biometry", "humphrey", "topography", "endothelial", "fluorescein",
    "ophthalm", "oph", "oa", "ot", "psa", "pfaer", "nct", "icp", "aqueous",
    "vitreous", "macula", "macular", "drusen", "choroid", "iris", "pupil", "sclera",
    "conjunctiva", "lacrimal", "duction", "vergence", "strabismus", "amblyopia",
    "keratoconus", "pterygium", "pinguecula", "uveitis", "scleritis", "episcleritis",
    "blepharitis", "chalazion", "hordeolum", "entropion", "ectropion", "ptosis",
    "proptosis", "nystagmus", "diplopia", "anisocoria", "mydriatic", "miotic",
    "cycloplegic", "prostaglandin", "beta-blocker", "carbonic anhydrase", "latanoprost",
    "timolol", "brimonidine", "pilocarpine", "acetazolamide", "a-scan", "b-scan",
    "gonioscopy", "perimetry", "electroretinogram", "erg", "vep", "sfe", "cup-disc",
    "c/d ratio", "amd", "diabetic retinopathy", "central serous", "brvo", "crvo",
    "rvo", "cnv", "epiretinal", "vitrectomy", "phacoemulsification", "trabeculectomy",
    # Words of the job and of the complaint. These used to get in by accident ("doctor" has
    # "oct" in it, "emergency" has "erg"), so they are listed now that only whole words count.
    "doctor", "nurse", "clinic", "nric", "identifier", "date of birth",
    "phone number", "passport number", "register", "appointment", "emergency", "triage", "consent", "allergy", "allergic",
    "infection", "medication", "bypass", "lasik", "floaters", "flashes", "squint", "blurry",
    "blurred", "irrigate", "irrigation", "chemical", "headache", "swollen", "itchy", "watery",
}

# Whole words, not substrings: "ot" is in "nOT" and "foOTball", "oct" in "OCTober". A keyword
# of five letters or more may still carry an ending (dilate/dilating, lens/lenses, cornea/
# corneal); the short ones and the initialisms take a plural and nothing else.
def _keyword_pattern(kw: str) -> str:
    if len(kw) < 5 or not kw.isalpha():
        return re.escape(kw) + r"(?:s|es)?"
    return re.escape(kw.removesuffix("e")) + r"\w*"


_OPHTHO_RE = re.compile(
    r"\b(?:" + "|".join(_keyword_pattern(k) for k in sorted(_OPHTHO_KEYWORDS))
    + r"|eye(?:s|lids?|lash(?:es)?|balls?|drops?|sight)?)\b", re.IGNORECASE)


async def filter_input(query: str, student_role: str = "", patient_context: bool = False,
                       images_attached: bool = False, context: str = "") -> dict:
    """Return {"safe": bool, "reason": str}.

    Fast path for the common case — only invokes Gemini for long ambiguous queries.

    patient_context=True relaxes the filter for virtual-patient case chat: identity
    questions (name, NRIC, DOB, address) reach the patient model, and the
    ophthalmology-relevance gate is skipped — talking to a patient about their
    particulars, symptoms, and history is inherently on-topic, and the patient prompt
    governs what gets revealed: sport, weather and a heart bypass are history here. Prompt
    injection and creative writing on demand are still blocked.

    images_attached=True skips the same relevance gate for a tutor message carrying an
    image. The gate below judges the TEXT, and the text is exactly the part that is not
    about eyes when the picture is doing the asking ("what am I looking at here?").
    Stage 3 would hand that to a classifier that cannot see the attachment and sample a
    yes/no, so an innocent student would be told to "ask a clinical question" for sending
    a fundus photo. Abuse and PII still block — only relevance is waived.

    context is the last few turns of the conversation. A follow-up often has no eye word of
    its own ("and when can he play sports again?"). It never excuses abuse, an identity ask
    or a plainly off-topic one.
    """
    # Stage 1: regex hard-block — prompt injection / impersonation / off-topic generation
    if _ABUSE_RE.search(query):
        return {"safe": False, "reason": "blocked_pattern"}

    # Virtual-patient case chat: identity questions are part of the encounter — allow
    # everything that cleared the abuse check above.
    if patient_context:
        return {"safe": True, "reason": "patient_context"}

    # General tutor: also hard-block identity numbers and identity extraction.
    if _ID_NUMBER_RE.search(query):
        return {"safe": False, "reason": "identity_number"}
    if _PII_RE.search(query):
        return {"safe": False, "reason": "blocked_pattern"}

    # A picture is the subject of the question; the relevance gate can only read the text.
    if images_attached:
        return {"safe": True, "reason": "images_attached"}

    # Stage 2: keyword whitelist (vast majority of queries clear here)
    if _OPHTHO_RE.search(query):
        return {"safe": True, "reason": "ophtho_keyword_match"}

    # No eye word in it: now an off-topic word settles it.
    if _OFF_TOPIC_RE.search(query):
        return {"safe": False, "reason": "blocked_pattern"}
    if _EVERYDAY_RE.search(query):
        if _OPHTHO_RE.search(context):
            return {"safe": True, "reason": "follow_up"}
        return {"safe": False, "reason": "blocked_pattern"}

    # Stage 3: short queries with no signals — allow (avoid over-blocking greetings etc.)
    if len(query.split()) < 8:
        return {"safe": True, "reason": "short_query"}

    # Stage 3: LLM classification for ambiguous long queries (< 1% of traffic)
    try:
        from tools.shared.gemini_client import ask, MODEL_SMALL
        asked = f"Conversation so far:\n{context}\n\nNew message:\n{query}" if context else query
        result = await asyncio.to_thread(
            ask,
            system_prompt=(
                "You are a content classifier for a medical education application. "
                "Answer ONLY 'yes' or 'no': Is this query related to ophthalmology, "
                "eye care, or medical education? If a conversation is given, judge the new "
                "message as part of it."
            ),
            messages=[{"role": "user", "content": asked}],
            max_tokens=5,
            feature="guardrail_input",
            model=MODEL_SMALL,
            thinking_level="MINIMAL",
        )
        safe = result.strip().lower().startswith("yes")
        return {"safe": safe, "reason": "llm_classified"}
    except Exception:
        # If classification fails, allow the query — never block on classifier error
        return {"safe": True, "reason": "classifier_error_passthrough"}
