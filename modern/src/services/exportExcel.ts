import {strToU8,zipSync} from 'fflate';
import {entryKind,type Word} from '../domain';

const NS='http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const REL='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const PKG='http://schemas.openxmlformats.org/package/2006/relationships';
const prefix='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const escapeXml=(value:string)=>value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uD800-\uDFFF]/gu,'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&apos;');
const textCell=(ref:string,value:string,style:number)=>'<c r="'+ref+'" s="'+style+'" t="inlineStr"><is><t xml:space="preserve">'+escapeXml(value)+'</t></is></c>';
const numCell=(ref:string,value:number,style:number)=>'<c r="'+ref+'" s="'+style+'"><v>'+value+'</v></c>';
const date=(timestamp:number)=>{const d=new Date(timestamp);return Number.isFinite(d.getTime())?d.toISOString().slice(0,10):'';};
const headers=['No.','English','Persian / Dari','Date added','Tags','Example'];
const names=['Words','Learned','Sentences'] as const;
export function groupExportWords(words:readonly Word[]){
 const groups:Record<typeof names[number],Word[]>={Words:[],Learned:[],Sentences:[]};
 for(const word of words){groups[entryKind(word)==='sentence'?'Sentences':word.kept?'Learned':'Words'].push(word);}
 for(const name of names)groups[name].sort((a,b)=>b.timestamp-a.timestamp);
 return groups;
}
function worksheet(words:Word[]):string{
 const cols=[8,48,48,17,28,52];
 const columnXml=cols.map((width,i)=>'<col min="'+(i+1)+'" max="'+(i+1)+'" width="'+width+'" customWidth="1"/>').join('');
 const head='<row r="1" ht="30" customHeight="1">'+headers.map((value,i)=>textCell(String.fromCharCode(65+i)+'1',value,1)).join('')+'</row>';
 const body=words.map((word,i)=>{
  const r=i+2,base=i%2===0?2:5;
  const en=word.en,fa=word.fa,tags=(word.tags??[]).join(', '),example=word.example??'';
  const lines=Math.max(...[en,fa,tags,example].map((v,j)=>v.split('\n').reduce((n,line)=>n+Math.max(1,Math.ceil(line.length/[42,42,23,45][j])),0)));
  const height=Math.min(300,Math.max(27,lines*17+8));
  return '<row r="'+r+'" ht="'+height+'" customHeight="1">'+numCell('A'+r,i+1,base+2)+textCell('B'+r,en,base)+textCell('C'+r,fa,base+1)+textCell('D'+r,date(word.timestamp),base+2)+textCell('E'+r,tags,base)+textCell('F'+r,example,base)+'</row>';
 }).join('');
 const end=Math.max(1,words.length+1);
 return prefix+'<worksheet xmlns="'+NS+'"><dimension ref="A1:F'+end+'"/><sheetViews><sheetView showGridLines="0" workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft" activeCell="A2" sqref="A2"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="24"/><cols>'+columnXml+'</cols><sheetData>'+head+body+'</sheetData><autoFilter ref="A1:F'+end+'"/></worksheet>';
}
const styles=prefix+'<styleSheet xmlns="'+NS+'">'+
 '<fonts count="2"><font><sz val="11"/><color rgb="FF20332F"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts>'+
 '<fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF146464"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFEAF4F1"/><bgColor indexed="64"/></patternFill></fill></fills>'+
 '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'+
 '<cellXfs count="8"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>'+
 [0,3].map(fill=>['left','right','center'].map((alignment,i)=>'<xf numFmtId="0" fontId="0" fillId="'+fill+'" borderId="0" xfId="0" applyFill="1" applyAlignment="1"><alignment horizontal="'+alignment+'" vertical="center" wrapText="1"'+(i===1?' readingOrder="2"':'')+'/></xf>').join('')).join('')+
 '</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
export function buildVocabularyExcel(words:readonly Word[]):Uint8Array{
 const groups=groupExportWords(words);
 const parts:Record<string,string>={};
 parts['[Content_Types].xml']=prefix+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'+names.map((_,i)=>'<Override PartName="/xl/worksheets/sheet'+(i+1)+'.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>').join('')+'</Types>';
 parts['_rels/.rels']=prefix+'<Relationships xmlns="'+PKG+'"><Relationship Id="rId1" Type="'+REL+'/officeDocument" Target="xl/workbook.xml"/></Relationships>';
 parts['xl/workbook.xml']=prefix+'<workbook xmlns="'+NS+'" xmlns:r="'+REL+'"><bookViews><workbookView activeTab="0"/></bookViews><sheets>'+names.map((name,i)=>'<sheet name="'+name+'" sheetId="'+(i+1)+'" r:id="rId'+(i+1)+'"/>').join('')+'</sheets></workbook>';
 parts['xl/_rels/workbook.xml.rels']=prefix+'<Relationships xmlns="'+PKG+'">'+names.map((_,i)=>'<Relationship Id="rId'+(i+1)+'" Type="'+REL+'/worksheet" Target="worksheets/sheet'+(i+1)+'.xml"/>').join('')+'<Relationship Id="rId4" Type="'+REL+'/styles" Target="styles.xml"/></Relationships>';
 parts['xl/styles.xml']=styles;
 names.forEach((name,i)=>{parts['xl/worksheets/sheet'+(i+1)+'.xml']=worksheet(groups[name]);});
 return zipSync(Object.fromEntries(Object.entries(parts).map(([key,value])=>[key,strToU8(value)])),{level:3});
}
