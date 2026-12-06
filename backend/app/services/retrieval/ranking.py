"""
Ranking, Tokenization, Transliteration Normalization, and Bilingual Synonym Expansion.

Implements an offline Okapi BM25 + bilingual synonym/transliteration model tailored
for English, Telugu, and Romanized Telugu citizen-service queries without requiring
internet access or remote embedding models.
"""

import math
import re
from typing import Set

ENGLISH_STOP_WORDS: Set[str] = {
    "a", "about", "above", "after", "again", "against", "all", "am", "an", "and", "any",
    "are", "as", "at", "be", "because", "been", "before", "being", "below", "between",
    "both", "but", "by", "can", "could", "did", "do", "does", "doing", "don", "down",
    "during", "each", "few", "for", "from", "further", "get", "had", "has", "have",
    "having", "he", "her", "here", "hers", "herself", "him", "himself", "his", "how",
    "i", "if", "in", "into", "is", "it", "its", "itself", "just", "me", "more", "most",
    "my", "myself", "no", "nor", "not", "now", "of", "off", "on", "once", "only", "or",
    "other", "our", "ours", "ourselves", "out", "over", "own", "s", "same", "she",
    "should", "so", "some", "someone", "such", "t", "than", "that", "the", "their",
    "theirs", "them", "themselves", "then", "there", "these", "they", "this", "those",
    "through", "to", "too", "under", "until", "up", "very", "was", "we", "were", "what",
    "when", "where", "which", "while", "who", "whom", "why", "will", "with", "would",
    "you", "your", "yours", "yourself", "yourselves"
}

TELUGU_STOP_WORDS: Set[str] = {
    "మరియు", "యొక్క", "లో", "నుండి", "తో", "కోసం", "లేదా", "కూడా", "ఆ", "ఈ", "ఒక",
    "ఉన్న", "చేసి", "అని", "కానీ", "వారి", "తన", "పై", "వద్ద", "గురించి", "ఏమిటి", "ఎలా",
    "ఎవరు", "ఎక్కడ", "అంటే"
}

# Bilingual synonyms, Telugu equivalents, and Romanized Telugu/Indian transliterations
BILINGUAL_SYNONYMS: dict[str, list[str]] = {
    # Agriculture & Farmers
    "farmer": ["రైతు", "రైతులు", "రైతులకు", "వ్యవసాయం", "కౌలు", "kisan", "rythu", "krishi", "agriculture"],
    "farmers": ["farmer", "రైతులు", "రైతులకు", "రైతు", "kisan", "rythu", "agriculture"],
    "రైతు": ["farmer", "farmers", "kisan", "pm-kisan", "rythu", "agriculture"],
    "రైతులు": ["farmer", "farmers", "kisan", "pm-kisan", "rythu", "వ్యవసాయం"],
    "రైతులకు": ["farmer", "farmers", "kisan", "pm-kisan", "rythu", "agriculture"],
    "rythu": ["farmer", "రైతు", "bharosa", "bima", "kisan"],
    "kisan": ["farmer", "pm-kisan", "pmkisan", "రైతు", "పీఎం కిసాన్"],
    "pmkisan": ["pm-kisan", "kisan", "farmer", "పీఎం కిసాన్"],
    "ekyc": ["e-kyc", "pm-kisan", "aadhaar", "ఈకేవైసీ"],
    "crop": ["fasal", "pmfby", "kcc", "agriculture", "పంట"],

    # Health
    "health": ["ఆరోగ్యం", "ఆరోగ్య", "ఆసుపత్రి", "బీమా", "hospital", "ayushman", "pmjay", "aarogyasri", "medical"],
    "ఆరోగ్యం": ["health", "hospital", "ayushman", "pmjay", "aarogyasri", "medical"],
    "ఆరోగ్యశ్రీ": ["aarogyasri", "rajiv aarogyasri", "telangana", "health", "10 lakh"],
    "aarogyasri": ["ఆరోగ్యశ్రీ", "arogyasri", "telangana", "health", "hospital"],
    "arogyasri": ["aarogyasri", "ఆరోగ్యశ్రీ", "telangana", "health"],
    "ayushman": ["pm-jay", "pmjay", "ఆయుష్మాన్", "health", "5 lakh"],
    "hospital": ["ఆసుపత్రి", "health", "pm-jay", "aarogyasri", "treatment"],

    # Education & Scholarships
    "student": ["విద్యార్థి", "విద్యార్థులు", "విద్యార్థులకు", "scholarship", "scholarships", "nsp", "epass", "college", "school"],
    "students": ["student", "విద్యార్థులు", "విద్యార్థులకు", "scholarship", "scholarships", "nsp", "epass"],
    "scholarship": ["స్కాలర్‌షిప్", "స్కాలర్‌షిప్‌లు", "ఉపకార", "student", "students", "nsp", "epass", "nmmss", "pm-usp"],
    "scholarships": ["scholarship", "స్కాలర్‌షిప్", "స్కాలర్‌షిప్‌లు", "student", "students", "nsp", "epass"],
    "స్కాలర్‌షిప్": ["scholarship", "scholarships", "nsp", "epass", "student"],
    "విద్యార్థులు": ["student", "students", "scholarship", "scholarships", "nsp", "epass"],
    "epass": ["e-pass", "telangana", "scholarship", "fee reimbursement", "ఈపాస్"],
    "education": ["విద్య", "పాఠశాల", "rte", "school", "student", "scholarship"],
    "విద్య": ["education", "school", "rte", "student", "scholarship"],

    # Cybercrime & UPI / Banking Fraud
    "upi": ["cybercrime", "1930", "fraud", "scam", "rbi", "unauthorized", "stolen", "యూపీఐ"],
    "stolen": ["fraud", "scam", "1930", "cybercrime", "unauthorized", "upi"],
    "fraud": ["scam", "cybercrime", "1930", "upi", "unauthorized", "rbi", "మోసం"],
    "scam": ["fraud", "cybercrime", "1930", "upi", "మోసం"],
    "cybercrime": ["1930", "fraud", "upi", "scam", "phishing", "hacked", "సైబర్ క్రైమ్"],
    "cyber": ["cybercrime", "1930", "upi", "fraud", "సైబర్"],
    "మోసం": ["fraud", "scam", "cybercrime", "1930", "consumer"],
    "bank": ["బ్యాంకు", "jan dhan", "pmjdy", "rbi", "ombudsman", "unauthorized", "overdraft"],
    "బ్యాంకు": ["bank", "jan dhan", "pmjdy", "rbi", "ombudsman"],

    # Legal Rights, RTI, Consumer, Police, Legal Aid
    "rti": ["సమాచారం", "సమాచార", "హక్కు", "information", "rtionline", "pio", "cic", "ఆర్టీఐ"],
    "information": ["rti", "సమాచారం", "సమాచార", "rtionline", "transparency"],
    "సమాచార": ["rti", "information", "rtionline", "transparency"],
    "సమాచారం": ["rti", "information", "rtionline"],
    "rights": ["హక్కులు", "హక్కు", "చట్టం", "act", "legal", "constitution", "protection"],
    "హక్కు": ["right", "rights", "act", "law", "legal", "rti"],
    "హక్కులు": ["rights", "law", "act", "legal", "justice"],
    "consumer": ["వినియోగదారు", "వినియోగదారుల", "1915", "edaakhil", "defective", "product", "complaint", "refund"],
    "defective": ["consumer", "product", "1915", "edaakhil", "refund", "complaint", "లోపం"],
    "product": ["consumer", "defective", "1915", "edaakhil", "seller", "mrp"],
    "వినియోగదారు": ["consumer", "1915", "edaakhil", "defective", "complaint"],
    "police": ["పోలీస్", "ఎఫ్ఐఆర్", "fir", "zero fir", "bnss", "station", "complaint"],
    "fir": ["police", "zero fir", "bnss", "complaint", "ఎఫ్ఐఆర్"],
    "పోలీస్": ["police", "fir", "zero fir", "112"],
    "legal": ["న్యాయ", "చట్టపరమైన", "nalsa", "15100", "dlsa", "aid", "lawyer", "law"],
    "aid": ["nalsa", "15100", "dlsa", "free legal", "lawyer"],
    "న్యాయ": ["legal", "nalsa", "15100", "court", "law"],
    "women": ["మహిళ", "మహిళల", "మహిళలకు", "mahalakshmi", "pwdva", "posh", "181", "sakhi", "maternity"],
    "మహిళలు": ["women", "mahalakshmi", "181", "pwdva", "posh"],
    "child": ["పిల్లలు", "బాల", "బాలల", "pocso", "1098", "rte", "sukanya"],
    "senior": ["వృద్ధులు", "వయోవృద్ధులు", "తల్లిదండ్రులు", "elderly", "14567", "pension", "ignoaps"],
    "pension": ["పింఛను", "పెన్షన్", "చేయూత", "cheyutha", "aasara", "ignoaps", "nsap", "atal", "apy"],
    "పింఛను": ["pension", "cheyutha", "ignoaps", "nsap", "apy"],
    "పెన్షన్": ["pension", "cheyutha", "ignoaps", "nsap", "apy"],

    # Identity, Documents & Telangana Citizen Services
    "aadhaar": ["ఆధార్", "uidai", "myaadhaar", "1947", "address", "ekyc", "biometric"],
    "ఆధార్": ["aadhaar", "uidai", "myaadhaar", "1947", "ekyc"],
    "income": ["ఆదాయ", "ఆదాయం", "meeseva", "certificate", "tahsildar", "aadaayam"],
    "ఆదాయ": ["income", "certificate", "meeseva", "telangana"],
    "aadaayam": ["income", "certificate", "meeseva", "telangana"],
    "caste": ["కుల", "కులం", "integrated", "meeseva", "community", "kulam"],
    "కుల": ["caste", "community", "meeseva", "telangana"],
    "residence": ["నివాస", "nativity", "domicile", "meeseva", "nivasam"],
    "certificate": ["ధృవీకరణ", "meeseva", "income", "caste", "birth", "death", "residence"],
    "ధృవీకరణ": ["certificate", "meeseva", "income", "caste", "birth"],
    "birth": ["జనన", "crs", "meeseva", "ghmc", "certificate"],
    "ration": ["రేషన్", "epds", "fsc", "food security", "onorc"],
    "రేషన్": ["ration", "epds", "fsc", "food security"],
    "meeseva": ["మీసేవ", "mee seva", "telangana", "certificate", "income", "caste", "residence"],
    "మీసేవ": ["meeseva", "telangana", "certificate", "income", "caste"],
    "telangana": ["తెలంగాణ", "meeseva", "cheyutha", "mahalakshmi", "gruha jyothi", "aarogyasri", "ghmc", "epass", "dharani"],
    "తెలంగాణ": ["telangana", "meeseva", "cheyutha", "mahalakshmi", "aarogyasri", "epass"],
    "ghmc": ["జీహెచ్‌ఎంసీ", "hyderabad", "property tax", "birth", "telangana"],
    "land": ["భూమి", "ధరణి", "dharani", "bhu bharati", "pattadar", "ror", "passbook"],
    "dharani": ["land", "bhu bharati", "pattadar", "telangana", "ధరణి"],
    "electricity": ["విద్యుత్", "కరెంట్", "gruha jyothi", "surya ghar", "tgspdcl", "1912"],
    "water": ["నీరు", "జలమండలి", "hmwssb", "155313", "hyderabad"],
    "housing": ["ఇల్లు", "ఇళ్లు", "ఇండ్లు", "ఆవాస్", "pmay", "indiramma", "house", "tenant", "rent"],
    "ఇల్లు": ["housing", "pmay", "indiramma", "house"],
    "gas": ["గ్యాస్", "lpg", "ujjwala", "pmuy", "mahalakshmi", "500"],
    "lpg": ["gas", "ujjwala", "pmuy", "mahalakshmi", "గ్యాస్"],
    "job": ["ఉద్యోగం", "ఉపాధి", "ncs", "pmkvy", "mgnrega", "employment", "career"],
    "jobs": ["job", "employment", "ncs", "pmkvy", "career", "ఉద్యోగాలు"],
    "employment": ["job", "jobs", "ncs", "mgnrega", "pmkvy", "ఉపాధి"],
    "loan": ["రుణం", "రుణాలు", "mudra", "svanidhi", "kcc", "stand-up", "vishwakarma"],
    "రుణం": ["loan", "mudra", "svanidhi", "kcc"],
    "grievance": ["ఫిర్యాదు", "complaint", "cpgrams", "pgportal", "consumer", "ombudsman"],
    "complaint": ["ఫిర్యాదు", "grievance", "consumer", "cybercrime", "police", "cpgrams"],
    "ఫిర్యాదు": ["complaint", "grievance", "consumer", "police", "cpgrams"],
    "labour": ["కార్మిక", "minimum wage", "wages", "salary", "samadhan", "eshram"],
    "tenant": ["అద్దె", "rent", "landlord", "eviction", "rera", "housing"],
    "privacy": ["గోప్యత", "dpdp", "personal data", "biometric"],
}


def tokenize_text(text: str) -> list[str]:
    """
    Tokenize English, Telugu Unicode (\u0C00-\u0C7F), and compound scheme/law IDs cleanly.
    Generates normalized compact forms for hyphenated words (e.g., pm-kisan -> pm, kisan, pmkisan).
    """
    if not text:
        return []

    raw_chunks = re.findall(r"[\u0C00-\u0C7F\w]+(?:-[\u0C00-\u0C7F\w]+)*", text.lower())
    filtered_tokens: list[str] = []

    for chunk in raw_chunks:
        candidates = [chunk]
        if "-" in chunk:
            compact = chunk.replace("-", "")
            parts = chunk.split("-")
            candidates.append(compact)
            candidates.extend(parts)

        for token in candidates:
            if token in ENGLISH_STOP_WORDS or token in TELUGU_STOP_WORDS:
                continue
            if len(token) <= 1 and not re.match(r"[\u0C00-\u0C7F]", token):
                continue
            filtered_tokens.append(token)

    return filtered_tokens


def expand_query_with_synonyms(tokens: list[str]) -> list[str]:
    """
    Expand query tokens with verified bilingual and transliteration synonyms.
    Enables Telugu queries to retrieve English official acts and vice versa.
    """
    expanded = list(tokens)
    for token in tokens:
        if token in BILINGUAL_SYNONYMS:
            for syn in BILINGUAL_SYNONYMS[token][:6]:
                expanded.extend(tokenize_text(syn))
    return list(dict.fromkeys(expanded))


def compute_bm25_score(
    tf: int,
    doc_len: int,
    avg_doc_len: float,
    idf: float,
    k1: float = 1.5,
    b: float = 0.75,
) -> float:
    """Standard Okapi BM25 scoring formula for a single term in a document."""
    if tf <= 0 or idf <= 0:
        return 0.0

    numerator = tf * (k1 + 1)
    denominator = tf + k1 * (1 - b + b * (doc_len / (avg_doc_len if avg_doc_len > 0 else 1.0)))
    return idf * (numerator / denominator)
