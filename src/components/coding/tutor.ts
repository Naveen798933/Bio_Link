import type { Replay } from './TracePanel';

const lessons = [
  ['floor division double slash // division divide / remainder modulus modulo % quotient arithmetic operators','/ normal division. // result ni kinda unna integer vaipu round chesthundi. % remainder isthundi.\n10 / 3 → 3.333…\n10 // 3 → 3\n-10 // 3 → -4\n10 % 3 → 1'],
  ['exponent power ** precedence bodmas operators','** ante power. 2 ** 3 + 10 % 3 lo mundu power 8, remainder 1. Tarvatha 8 + 1 = 9. ^ ante bitwise XOR.'],
  ['variables variable assign assignment store value swap','x = 5 ante x ane name ki 5 assign chestham. x = x + 2 lo old value 5 tho 2 add chesi 7 ni x ki assign chestham. Visualize lo Variable history chudu.'],
  ['comparison compare equal == != greater less boolean','Single = assignment. Double == values equal aa ani check chesthundi. x = 10 tarvatha print(x == 10) True isthundi. != ante equal kaadhu.'],
  ['input stdin read user keyboard enter eof','input() oka line ni string ga isthundi. Sample Stdin lo prathi input ki separate line ivvu. Number kosam n = int(input()) try cheyi.'],
  ['type conversion casting convert int str float data types datatype string','type(x) tho data type telusthundi. int("12") number 12 isthundi. str(12) text isthundi. int("2.5") fail avuthundi, float("2.5") use cheyi.'],
  ['loop loops for range iteration repeat while','for i in range(3): lo i values 0, 1, 2. Stop number include kaadhu. while condition True unnantha varaku repeat avuthundi. Loop body lo condition eppudu False avuthundo check cheyi.'],
  ['if else elif condition branch','if condition True ayithe aa block run avuthundi. False ayithe next elif check chesthundi. Edhi match kaakapothe else run avuthundi.'],
  ['indentation indent spaces tabs comments comment #','Block start chese colon tarvatha next line ki 4 spaces ivvu. Oke block lo indentation same undali. Strings bayata # tarvatha aa line lo unna text comment.'],
  ['function def return arguments parameters','def tho function define chestham. Call chesinappudu body run avuthundi. return value caller ki pampisthundi. print screen meeda chupisthundi.'],
  ['list indexing index slicing array append','List lo first index 0. a = [10,20,30] ayithe a[1] value 20. a[1:3] result [20,30]. Last element ki a[-1].'],
  ['print hello world display sep end','print("Hello", "Mama", sep="-") output Hello-Mama. sep values madhya vasthundi. end default newline, end="" isthe next print same line lo vasthundi.'],
  ['python introduction beginner start installation install vscode setup','Ee playground lo install cheyyakunda Python run cheyochu. print("Hello, Mama!") tho start cheyi. Laptop setup kosam Notes lo Day 02 open cheyi.'],
  ['logical and or not','and lo rendu conditions true ayithe result true. or lo okati true ayina saripothundi. not truth value ni reverse chesthundi. Example: print(3 > 1 and 5 > 2) → True.'],
];
const fixes: [RegExp,string][] = [
  [/ZeroDivisionError|division by zero|modulo by zero/i,'Divisor zero undhi. /, //, % mundu divisor check cheyi. Example:\nif b != 0:\n    print(a / b)\nelse:\n    print("Zero divisor")'],
  [/IndentationError|TabError|expected an indented/i,'Block lo indentation mismatch undhi. Colon tarvatha body ki 4 spaces ivvu. Tabs, spaces mix cheyyaku.'],
  [/NameError|not defined/i,'Variable spelling, capital letters, scope check cheyi. Value assign chesina tarvatha use cheyi. Text ayithe quotes pettu.'],
  [/TypeError/i,'Operation ki values types match avvatledemo. type() tho check cheyi. Example: 5 + int("2") → 7, str(5) + "2" → "52".'],
  [/ValueError/i,'Value format check cheyi. Example: int("3.5") fail avuthundi. Decimal input kosam float("3.5") use cheyi.'],
  [/IndexError/i,'Index range daatindhi. First index 0, last positive-side index len(items)-1. Empty list lo item access cheyyaku.'],
  [/KeyError/i,'Dictionary lo aa key undho check cheyi. Optional key ayithe data.get("name") use cheyochu.'],
  [/SyntaxError|invalid syntax/i,'Error line tho paatu previous line kuda chudu. Quotes, brackets close chesava? if, for, def headers ki colon pettava?'],
  [/EOFError|end of file/i,'Sample Stdin lo input() calls ki saripoye lines ivvu.'],
];
function features(s:string) {
  const result = new Set<string>();
  for (const word of s.toLowerCase().match(/[a-z]+|\/\/|\*\*|==|!=|[%/#]/g) ?? []) {
    result.add(word);
    if (word.length >= 4) for(let i=0;i<=word.length-3;i++) result.add(':'+word.slice(i,i+3));
  }
  return result;
}
const corpus = lessons.map(([words])=>features(words));
function topic(q:string) {
  const words=features(q);
  let best=-1, high=0;
  corpus.forEach((doc,i)=>{
    let score=0;
    for(const word of words) if(doc.has(word)) score+=word.startsWith(':')?0.35:3;
    if(score>high){best=i;high=score;}
  });
  return high>=1.4 ? lessons[best]?.[1] : undefined;
}
export type Context = {code:string; error:string; output:string; trace:Replay|null; ran:boolean};
export function help(q:string,{code,error,output,trace,ran}:Context): string {
  const steps=trace?.steps ?? [];
  const lines=code.split('\n');
  const match=/\bline\s*(\d+)/i.exec(q);
  const line=match?Number(match[1]):0;
  const hint=fixes.find(([re])=>re.test(error))?.[1];
  if (/error|fix|bug|wrong|thappu|mistake|debug/i.test(q) || fixes.some(([re])=>re.test(q))) {
    if (!error) return fixes.find(([re])=>re.test(q))?.[1] ?? (ran?'Ee run lo error ledhu. Expected output tho compare cheyi.':'Mundu Run Code nokku. Error vasthe ikkada explain chestha.');
    return error.slice(0,300)+'\n\n'+(hint ?? 'Error Console lo first message chudu. Sample Stdin, syntax, selected line check cheyi.');
  }
  if (match && (!line || line>lines.length)) return 'Ee code lo unna line number ivvu.';
  if (/explain code|explain my code|code explain|line by line|naa code|na code|step by step/i.test(q) || match) {
    const group=steps.filter(s=>!line||s.line===line);
    if(!group.length) return (line?lines[line-1].trim()+'\n':'')+(error && hint ? hint : steps.length?'Recorded steps lo ee line execute avvaledhu. Condition leda trace limit check cheyi.':'Visualize nokki malli adugu. Appudu actual execution steps tho explain chestha.');
    const parts=group.slice(0,10).map(s=>{
      const prev=steps[steps.indexOf(s)-1];
      const delta=s.values.filter(([n,v])=>prev?.scope!==s.scope||!prev.values.some(([k,x])=>k===n&&x===v));
      const expression = /^\s*([a-zA-Z_]\w*)\s*=\s*(\w+)\s*(\*\*|\/\/|[+*/%-])\s*(\w+)\s*$/.exec(lines[s.line-1]??'');
      const resolve = (key:string) => /^\d+$/.test(key) ? key : prev?.scope===s.scope ? prev.values.find(([n])=>n===key)?.[1] : undefined;
      if(expression && !s.error) {
        const [,name,a,op,b]=expression;
        const left=resolve(a), right=resolve(b), result=s.values.find(([n])=>n===name)?.[1];
        if(left && right && result) return 'L'+s.line+' · '+name+' = '+a+' '+op+' '+b+'\n'+left+' '+op+' '+right+' → '+result+'. Ee value '+name+' ki assign ayyindhi.';
      }
      const added=s.output.slice(prev?.output.length??0);
      return 'L'+s.line+' · '+(lines[s.line-1]??'').trim().slice(0,90)+'\n'+(s.error || [delta.map(([n,v])=>n+' = '+v).join(', '),added?'Print ayyindhi: '+added.trim():''].filter(Boolean).join(' · ').slice(0,180) || 'Chupinchina values lo maarpu ledhu.');
    });
    return parts.join('\n\n')+(group.length>10||trace?.truncated?'\n\nKonni steps maatrame chupisthunna. Dry run table chudu.':'');
  }
  if (/output|result|answer|enduku vach/i.test(q)) {
    if (!ran) return 'Mundu Run Code leda Visualize nokku.';
    if(error) return help('fix error',{code,error,output,trace,ran});
    if(!output) return 'Output empty ga undhi. print() add chesi aa line execute avuthundho chudu.';
    const i=steps.findIndex((s,j)=>s.output!==(steps[j-1]?.output??''));
    return 'Actual output:\n'+output.slice(0,400)+'\n'+(i<0?'Ela vachindho chudataniki Visualize nokku.':help('explain code',{code,error,output,trace,ran}));
  }
  return topic(q) ?? 'Ee doubt ki local match dorakaledhu. “floor division”, “input”, “loops”, “line 2” leda “fix error” ani adugu.';
}
