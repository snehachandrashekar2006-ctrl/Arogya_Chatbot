import requests

url = "http://127.0.0.1:8001/chat"
payload = {
    "message": "hello",
    "session_id": "test-session-1",
    "language": "English"
}
response = requests.post(url, json=payload, stream=True)
print(f"Status Code: {response.status_code}")
for chunk in response.iter_content(chunk_size=None):
    print(chunk.decode())
