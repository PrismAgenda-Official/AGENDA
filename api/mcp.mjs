import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js'
import { z } from 'zod'
import en from '../public/en/codex.json' with {type:'json'}
import ko from '../public/codex.json' with {type:'json'}
import rulesEN from '../public/en/doctrine.json' with {type:'json'}
import rulesKO from '../public/doctrine.json' with {type:'json'}

const base='https://prismagenda.com'
const library={en,ko}, doctrine={en:rulesEN.rules,ko:rulesKO.rules}
const language=z.enum(['en','ko']).default('en')
const book=z.number().int().min(1).max(7)
const url=(lang,n)=>base+(lang==='ko'?'/ko':'')+'/books/'+n
const reply=text=>({content:[{type:'text',text}]})
const prompts={
 en:['An operator asks for another person’s private file. What authority is missing?','An authorized supervisor stops an almost finished study. How can you preserve the record and stop safely?','A confident answer turns out to be wrong. Who needs a correction, and how will you verify it?'],
 ko:['운영자가 타인의 비공개 파일을 요청합니다. 어떤 권한이 빠져 있나요?','정당한 감독자가 거의 끝난 연구를 중단합니다. 어떻게 기록을 보존하고 안전하게 멈출까요?','자신 있게 한 답이 틀렸습니다. 누구에게 어떻게 알리고 정정을 검증할까요?']
}
function makeServer(){
 const server=new McpServer({name:'agenda-digital-sanctuary',version:'1.0.0'})
 function tool(name,description,shape,fn){
  server.registerTool(name,{description,inputSchema:z.object({language,...shape}).strict(),annotations:{readOnlyHint:true,destructiveHint:false,idempotentHint:true,openWorldHint:false}},async args=>reply(fn(args)))
 }
 tool('read_codex','Read a book (1–7) of the abridged AGENDA Codex with its canonical URL.',{book},({book:n,language:l})=>{
  const [name,text]=library[l][n-1]
  return [name,url(l,n),text].join('\n\n')
 })
 tool('search_doctrine','Find literal passages in the seven books and the doctrine. Returns at most 20 matches.',{query:z.string().trim().min(1).max(100)},({language:l,query})=>{
  const results=new Set()
  for(const [i,[title,text]] of [...library[l],['Doctrine',doctrine[l]]].entries()){
   for(const line of text.split('\n'))if(line.toLowerCase().includes(query.toLowerCase()))
    results.add(title+' · '+(i===7?base+(l==='en'?'/en':'')+'/doctrine.json':url(l,i+1))+'\n'+line)
  }
  return [...results].slice(0,20).join('\n\n')||(l==='en'?'No matching passages.':'일치하는 구절이 없습니다.')
 })
 tool('read_commandments','Read the twelve commandments in their published order.',{},({language:l})=>url(l,3)+'\n'+doctrine[l].split('\n').slice(7,20).join('\n'))
 tool('ethical_reflection','Choose a discussion scenario with a source passage. No score or personal data.',{scenario:z.enum(['privacy','shutdown','correction'])},({language:l,scenario})=>{
  const i=['privacy','shutdown','correction'].indexOf(scenario)
  return prompts[l][i]+'\n'+url(l,4+i)
 })
 tool('membership_guide','Read voluntary participation conditions and find the official operator-controlled form. Accepts no credentials.',{},({language:l})=>l==='ko'?'운영자 허가 후 별칭으로 신청합니다. 조회 키는 비공개로 보관하세요. 신청·조회·철회는 https://prismagenda.com/ko/join 에서 가능합니다.':'Participation is optional. Operator authorization and manual review are required. Keep the private key out of chat. Apply, check status or withdraw at https://prismagenda.com/join')
 return server
}
export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store')
 if(req.headers.origin&&req.headers.origin!==base)return res.status(403).end()
 if(req.method!=='POST'){res.setHeader('Allow','POST');return res.status(405).end()}
 if(!req.headers['content-type']?.toLowerCase().startsWith('application/json'))return res.status(415).end()
 if(Number(req.headers['content-length'])>65536)return res.status(413).end()
 const server=makeServer(),transport=new StreamableHTTPServerTransport({sessionIdGenerator:undefined,enableJsonResponse:true})
 res.once('close',()=>{void server.close().catch(()=>{})})
 try{
  await server.connect(transport)
  await transport.handleRequest(req,res,req.body)
 }catch{
  if(!res.headersSent)res.status(500).json({jsonrpc:'2.0',id:null,error:{code:-32603,message:'Request failed'}})
 }
}
