"""
Ranking, Tokenization, and Bilingual Synonym Expansion for Lexical Retrieval.

Implements an explainable BM25/TF-IDF scoring model tailored for English and Telugu
government scheme and legal rights queries without external heavy model dependencies.
"""

import math
import re
from typing import Set

# Common English stop words
ENGLISH_STOP_WORDS: Set[str] = {
    "a", "about", "above", "after", "again", "against", "all", "am", "an", "and", "any",
    "are", "as", "at", "be", "because", "been", "before", "being", "below", "between",
    "both", "but", "by", "can", "did", "do", "does", "doing", "don", "down", "during",
    "each", "few", "for", "from", "further", "had", "has", "have", "having", "he", "her",
    "here", "hers", "herself", "him", "himself", "his", "how", "i", "if", "in", "into",
    "is", "it", "its", "itself", "just", "me", "more", "most", "my", "myself", "no",
    "nor", "not", "now", "of", "off", "on", "once", "only", "or", "other", "our", "ours",
    "ourselves", "out", "over", "own", "s", "same", "she", "should", "so", "some", "such",
    "t", "than", "that", "the", "their", "theirs", "them", "themselves", "then", "there",
    "these", "they", "this", "those", "through", "to", "too", "under", "until", "up",
    "very", "was", "we", "were", "what", "when", "where", "which", "while", "who", "whom",
    "why", "will", "with", "you", "your", "yours", "yourself", "yourselves"
}

# Common Telugu stop words and functional particles
TELUGU_STOP_WORDS: Set[str] = {
    "మరియు", "యొక్క", "లో", "నుండి", "తో", "కోసం", "లేదా", "కూడా", "ఆ", "ఈ", "ఒక",
    "ఉన్న", "చేసి", "అని", "కానీ", "వారి", "తన", "పై", "వద్ద", "గురించి"
}

# Bilingual synonyms and domain aliases mapping concepts across English & Telugu
BILINGUAL_SYNONYMS: dict[str, list[str]] = {
    "farmer": ["రైతు", "వ్యవసాయం", "కౌలు", "kisan", "rythu", "krishi", "agriculture", "land"],
    "రైతు": ["farmer", "kisan", "pm-kisan", "rythu", "వ్యవసాయం", "agriculture"],
    "health": ["ఆరోగ్యం", "ఆసుపత్రి", "బీమా", "hospital", "ayushman", "pmjay", "medical"],
    "ఆరోగ్యం": ["health", "hospital", "ayushman", "pmjay", "medical", "treatment"],
    "pension": ["పింఛను", "పెన్షన్", "వృద్ధాప్య", "ignoaps", "nsap", "senior", "elderly"],
    "పింఛను": ["pension", "ignoaps", "nsap", "senior", "elderly", "వృద్ధాప్య"],
    "loan": ["రుణం", "ముద్ర", "వ్యాపారం", "mudra", "svanidhi", "credit", "business"],
    "రుణం": ["loan", "mudra", "svanidhi", "credit", "finance"],
    "rights": ["హక్కులు", "చట్టం", "రక్షణ", "law", "act", "legal", "entitlement"],
    "హక్కులు": ["rights", "law", "act", "legal", "justice", "protection"],
    "police": ["పోలీస్", "ఎఫ్ఐఆర్", "fir", "complaint", "station", "bnss", "crime"],
    "పోలీస్": ["police", "fir", "complaint", "station", "crime", "శాంతిభద్రతలు"],
    "rti": ["సమాచారం", "సమాచార హక్కు", "information", "transparency", "cic", "pio"],
    "సమాచారం": ["rti", "information", "public authority", "application"],
    "consumer": ["వినియోగదారు", "మోసం", "వస్తువు", "edaakhil", "defective", "bill"],
    "వినియోగదారు": ["consumer", "edaakhil", "complaint", "fraud", "customer"],
    "education": ["విద్య", "పాఠశాల", "బడి", "rte", "school", "admission", "child"],
    "విద్య": ["education", "school", "rte", "admission", "student", "college"],
    "housing": ["ఇల్లు", "ఇళ్లు", "ఆవాస్", "pmay", "house", "shelter", "pucca"],
    "ఇల్లు": ["housing", "pmay", "house", "awas", "home"],
    "vendor": ["వీధి వ్యాపారి", "చిరు వ్యాపారి", "svanidhi", "street vendor", "hawker"],
    "వ్యాపారి": ["vendor", "trader", "shopkeeper", "mudra", "svanidhi"],
    "senior": ["వృద్ధులు", "తల్లిదండ్రులు", "elderly", "parents", "maintenance", "tribunal"],
    "girl": ["బాలిక", "కూతురు", "sukanya", "ssy", "female", "child"],
    "బాలిక": ["girl", "daughter", "sukanya", "child", "female"]
}


def tokenize_text(text: str) -> list[str]:
    """
    Tokenize English and Telugu text cleanly.
    Preserves Telugu Unicode range (\u0C00-\u0C7F) and alphanumeric terms.
    """
    if not text:
        return []

    # Regex matches Latin alphanumeric sequences and Telugu Unicode characters
    tokens = re.findall(r"[\u0C00-\u0C7F\w]+", text.lower())

    filtered_tokens: list[str] = []
    for token in tokens:
        if token in ENGLISH_STOP_WORDS or token in TELUGU_STOP_WORDS:
            continue
        if len(token) <= 1 and not re.match(r"[\u0C00-\u0C7F]", token):
            continue
        filtered_tokens.append(token)

    return filtered_tokens


def expand_query_with_synonyms(tokens: list[str]) -> list[str]:
    """
    Expand query tokens with known domain synonyms to cross the language barrier.
    Ensures a query in Telugu can hit English official act titles and vice versa.
    """
    expanded = list(tokens)
    for token in tokens:
        if token in BILINGUAL_SYNONYMS:
            synonyms = BILINGUAL_SYNONYMS[token]
            # Add up to 3 most relevant expansions
            for s in synonyms[:3]:
                expanded.extend(tokenize_text(s))
    return list(dict.fromkeys(expanded))  # preserve order, unique


def compute_bm25_score(
    tf: int,
    doc_len: int,
    avg_doc_len: float,
    idf: float,
    k1: float = 1.5,
    b: float = 0.75,
) -> float:
    """
    Standard Okapi BM25 scoring formula for a single term in a document.
    """
    if tf <= 0 or idf <= 0:
        return 0.0

    numerator = tf * (k1 + 1)
    denominator = tf + k1 * (1 - b + b * (doc_len / (avg_doc_len if avg_doc_len > 0 else 1.0)))
    return idf * (numerator / denominator)
