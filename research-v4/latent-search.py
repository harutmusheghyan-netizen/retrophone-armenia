"""Optional local LSA worker: fit on a bounded corpus of normalized passages.
No network, no model downloads, no serialized executable model.
"""
import json
import sys
from pathlib import Path

def main():
    import numpy as np
    from sklearn.decomposition import TruncatedSVD
    from sklearn.feature_extraction.text import TfidfVectorizer
    from sklearn.preprocessing import normalize

    data = json.loads(Path(sys.argv[1]).read_text(encoding="utf-8"))
    documents = data["documents"]
    if not 3 <= len(documents) <= 500 or not all(isinstance(s,str) for s in documents):
        raise ValueError("LSA requires 3–500 passages")
    vectorizer = TfidfVectorizer(tokenizer=str.split, token_pattern=None, lowercase=False,
                                 max_features=12000, sublinear_tf=True)
    matrix = vectorizer.fit_transform(documents)
    query = vectorizer.transform([data["query"]])
    if not query.nnz or matrix.shape[1] < 3:
        print("[]")
        return
    dimensions = min(16, max(2, len(documents)//3), matrix.shape[0]-1, matrix.shape[1]-1)
    reducer = TruncatedSVD(n_components=dimensions, random_state=0, n_iter=7)
    doc_vectors = normalize(reducer.fit_transform(matrix))
    qvec = normalize(reducer.transform(query))
    scores = (doc_vectors @ qvec[0]).tolist()
    result = [{"index":i,"score":min(1.,float(s))}
              for i,s in enumerate(scores) if np.isfinite(s) and s >= .30]
    result.sort(key=lambda r:(-r["score"],r["index"]))
    print(json.dumps(result, allow_nan=False))

if __name__ == "__main__":
    try:
        main()
    except Exception as e:
        print(str(e)[:200], file=sys.stderr)
        sys.exit(1)
