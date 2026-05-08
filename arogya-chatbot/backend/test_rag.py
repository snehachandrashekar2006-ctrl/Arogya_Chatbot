import asyncio
import os
import sys

from config import is_provider_configured
print("config loaded")

from rag import generate_chat_response
print("rag loaded")

async def main():
    print(f"Provider configured: {is_provider_configured()}")
    print("Calling generate_chat_response...")
    response = await generate_chat_response("test-session", "Who are the doctors?", "English")
    print("Response received:")
    print(response)

if __name__ == "__main__":
    asyncio.run(main())
