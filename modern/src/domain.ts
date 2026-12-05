export interface Review { due: number; interval: number; count: number; correct: number }
export interface Word { en: string; fa: string; kept: boolean; memorize?: boolean; historyHidden?: boolean; timestamp: number; tags?: string[]; example?: string; kind?: 'word'|'sentence'; review?: Review }
export const legacyStorageKey = 'word_update_fix_v6';
export function isWord(value: unknown): value is Word { if (!value || typeof value !== 'object') return false; const w = value as Partial<Word>; return typeof w.en === 'string' && typeof w.fa === 'string' && typeof w.kept === 'boolean' && typeof w.timestamp === 'number' && Number.isFinite(w.timestamp); }
export function parseLegacyWords(raw: string): Word[] { const parsed: unknown = JSON.parse(raw); if (!Array.isArray(parsed) || !parsed.every(isWord)) throw new Error('Invalid vocabulary backup'); return parsed; }

// Prefer vocabulary phrases when there is no convincing clause evidence.
export function classifyText(text:string):'word'|'sentence' {
 const clean=text.trim().replace(/[’‘]/g,"'"),lower=clean.toLowerCase();
 const tokens=lower.match(/[\p{L}\p{N}]+(?:['‌-][\p{L}\p{N}]+)*/gu)??[];
 if(!tokens.length)return 'word';
 if(/[\u0600-\u06ff]/u.test(clean)){
  return tokens.length>1&&/(?:^|\s)(?:است|هست(?:م|ی|یم|ید|ند)?|بود(?:م|ی|یم|ید|ند)?|شد(?:م|ی|یم|ید|ند)?|دار(?:م|ی|د|یم|ید|ند)|رفت(?:م|ی|یم|ید|ند)?|آمد(?:م|ی|یم|ید|ند)?|کرد(?:م|ی|یم|ید|ند)?|کن(?:م|ی|د|یم|ید|ند)|می[‌ ]?[\p{L}]+)[.!?؟\s]*$/u.test(clean)?'sentence':'word';
 }
 const subject="(?:i|you|he|she|we|they|it|this|that|these|those|there|[\\p{L}]+)";
 const auxiliary="(?:am|is|are|was|were|have|has|had|do|does|did|can|could|may|might|must|shall|should|will|would)";
 const verb="(?:go|goes|went|come|comes|came|like|likes|love|loves|want|wants|need|needs|know|knows|think|thinks|see|sees|saw|say|says|said|eat|eats|ate|work|works|live|lives|study|studies|play|plays|run|runs|walk|walks|make|makes|made|take|takes|took|put|puts|read|reads|write|writes|wrote|sleep|sleeps|rain|rains|left|leave|leaves|arrived|arrives|happened|happens|look|looks|feel|feels|belong|belongs|help|helps|stop|stops|start|starts|[\\p{L}]+ed)";
 if(new RegExp("^(?:what|why|how|who|where|when|which)\\s+"+auxiliary+"\\b","iu").test(lower)||new RegExp("^"+auxiliary+"\\s+"+subject+"\\b","iu").test(lower))return 'sentence';
 if(/^(?:i'm|you're|he's|she's|it's|we're|they're|i've|you've|we've|they've|i'll|you'll|he'll|she'll|we'll|they'll|i'd|you'd|he'd|she'd|we'd|they'd)\s+\S/i.test(lower))return 'sentence';
 if(new RegExp("\\b"+subject+"\\s+"+auxiliary+"\\b","iu").test(lower))return 'sentence';
 if(new RegExp("^(?:i|you|he|she|we|they|it)\\s+(?:not\\s+)?"+verb+"\\b","iu").test(lower))return 'sentence';
 if(tokens.length>=2&&new RegExp("^(?:the|a|an|my|your|his|her|our|their)\\s+(?:[\\p{L}]+\\s+){1,4}"+verb+"\\b","iu").test(lower))return 'sentence';
 if(tokens.length>=2&&new RegExp("^(?:[\\p{L}]+)\\s+"+verb+"\\b","iu").test(lower)&&/[.!?]$/.test(clean)&&!/^(?:[A-Z][a-z]+\\s+){1,}[A-Z][a-z]+[.!?]?$/.test(clean))return 'sentence';
 if(/^(?:please\s+)?(?:put|take|bring|open|close|stop|listen|look|read|write|go|come|wait|sit|stand|turn|tell|give|let|don't)\s+\S/i.test(clean)&&/[.!?]$/.test(clean))return 'sentence';
 if(/^(?:stop|wait|go|run|listen|help)[.!]$/i.test(clean))return 'sentence';
 return 'word';
}
// Re-evaluate legacy automatic classifications without changing stored content.
export function entryKind(w:Word):'word'|'sentence'{return classifyText(w.en);}
export function learningWords(words:Word[]){return words.filter(w=>entryKind(w)==='word');}

// Review availability is shared by the navigation counter, dashboard and queue.
export function isDueForReview(word:Word,now:number):boolean{return !word.review||word.review.due<=now;}
export function reviewAvailability(words:readonly Word[],now:number):{count:number;nextDue:number|null}{
 let count=0,nextDue:number|null=null;
 for(const word of words){
  if(isDueForReview(word,now))count++;
  else if(word.review&&Number.isFinite(word.review.due)&&(nextDue===null||word.review.due<nextDue))nextDue=word.review.due;
 }
 return {count,nextDue};
}

// Explicit opt-in overrides legacy study history; old reviewed or kept items remain available.
export function isMemorizeItem(word:Word):boolean{return word.memorize??(word.kept||!!word.review);}
// Memorize is for lexical entries, not sentence translation. Use the English
// side so an equivalent Dari definition may naturally contain more words.
// This is a conservative local heuristic, not a full grammatical parser.
export function canMemorize(en:string,fa:string):boolean{
 const clean=en.trim().normalize('NFKC').replace(/[’‘]/g,"'");
 if(!clean||!fa.trim()||/[\r\n]/.test(clean)||/[?؟;؛]/.test(clean))return false;
 const phrase=clean.replace(/[.!]+$/,'').trim();
 if(!phrase||/[.!،,]/.test(phrase))return false;
 const tokens=phrase.match(/[\p{L}\p{N}]+(?:['‌-][\p{L}\p{N}]+)*/gu)??[];
 if(tokens.length<1||tokens.length>3||!tokens.some(t=>/\p{L}/u.test(t)))return false;
 if(classifyText(clean)==='sentence')return false;
 if(tokens.length===1)return true;
 const lower=phrase.toLowerCase().replace(/\s+/g,' ');
 // Common fixed lexical expressions, including phrasal verbs and compounds.
 if(/^(?:look up|look after|look forward to|take off|take care of|give up|give in|put off|put up with|carry on|carry out|find out|come across|come up with|run into|run out of|turn on|turn off|turn down|break down|set up|pick up|get along with|make up|go on|in spite of|as well as|by the way|on behalf of|in front of|good morning|good evening|good night|thank you)$/.test(lower))return true;
 // A subject pronoun followed by another token generally begins a clause;
 // question words and commands with pronoun objects are not vocabulary.
 if(/^(?:i|you|he|she|we|they|it|there|what|why|who|where|when|how)\s+\S/.test(lower))return false;
 if(/^(?:i'm|you're|he's|she's|it's|we're|they're|i've|you've|we've|they've|i'll|you'll|he'll|she'll|we'll|they'll|i'd|you'd|he'd|she'd|we'd|they'd)\s/.test(lower))return false;
 if(/^(?:please|don't|doesn't|didn't|can't|won't|let's)\s/.test(lower))return false;
 if(/^(?:am|is|are|was|were|do|does|did|can|could|will|would|should|must|may|might)\s+(?:i|you|he|she|we|they|it|this|that|there)\b/.test(lower))return false;
 if(/^(?:tell|give|show|help|call|ask|follow|trust|believe|leave|stop|do|read|write|open|close|take|bring|send|let|look at)\s+(?:me|you|him|her|us|them|it|this|that)\b/.test(lower))return false;
 // Identify short noun-subject clauses without relying on punctuation.
 // Avoid treating noun compounds and participial terms as sentences.
 if(/^(?:(?:the|a|an|my|your|his|her|our|their)\s+)?[\p{L}]+\s+(?:sings?|flies|fly|barks?|meows?|eats?|drinks?|sleeps?|runs?|walks?|talks?|speaks?|works?|arrives?|leaves?|died|dies|happens?|rains?|shines?|smiles?|cries|laughs?|waits?|agrees?|disagrees?|understands?|remembers?|forgets?|likes?|loves?|wants?|needs?|knows?|thinks?|says?|goes|comes|went|came|saw|said|fell|falls|won|wins|lost|loses|exists?)$/u.test(lower))return false;
 if(/^(?:\p{Lu}[\p{L}'-]*|(?:the|a|an|my|your|his|her|our|their)\s+[\p{L}'-]+)\s+(?:likes?|loves?|wants?|needs?|knows?|thinks?|says?|sees?|eats?|drinks?|reads?|writes?|studies|plays?|speaks?|learns?|helps?|visits?|calls?|makes?|takes?|bought|buys?|sold|sells?)\s+\S+$/u.test(phrase))return false;
 return true;
}
export function memorizeItems(words:readonly Word[]):Word[]{return words.filter(word=>isMemorizeItem(word)&&canMemorize(word.en,word.fa));}
