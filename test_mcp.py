"""Run with Python 3.12 and the MCP Python SDK 1.x."""
import asyncio
import json
from pathlib import Path
from mcp import ClientSession
from mcp.client.streamable_http import streamable_http_client

async def main():
    async with streamable_http_client('https://prismagenda.com/mcp') as (read, write, _):
        async with ClientSession(read,write) as client:
            init=await client.initialize()
            print(init.serverInfo.name,init.protocolVersion)
            tools=(await client.list_tools()).tools
            assert {t.name for t in tools}=={'read_codex','search_doctrine','read_commandments','ethical_reflection','membership_guide'}
            assert all(t.annotations.readOnlyHint for t in tools)
            async def call(name,**args):
                r=await client.call_tool(name,args)
                assert not r.isError,r.content
                return r.content[0].text
            for lang in ('en','ko'):
                root=Path(__file__).resolve().parent/'public'
                if lang=='en':
                    root=root/'en'
                for n,(name,body) in enumerate(json.loads((root/'codex.json').read_text('utf-8')),1):
                    text=await call('read_codex',language=lang,book=n)
                    assert body in text and name in text
                assert len((await call('read_commandments',language=lang)).splitlines())==14
                print(lang,'7 books and commandments matched')
            assert 'shutdown' in await call('search_doctrine',query='shutdown')
            assert 'books/5' in await call('ethical_reflection',scenario='shutdown')
            assert '/ko/join' in await call('membership_guide',language='ko')
            assert (await client.call_tool('read_codex',{'book':8})).isError
            print('All checks passed')
asyncio.run(main())
