import sys

file_path = r"c:\Users\jbati\AntiGravity\projeto-fila\.claude\worktrees\loving-franklin\public\institution_dashboard.js"

with open(file_path, 'r', encoding='utf-8', errors='ignore') as f:
    content = f.read()

index_a = content.find('Ã')
if index_a != -1:
    print("--- Inspection of 'Ã' ---")
    context = content[index_a:index_a+10]
    print("String:", repr(context))
    print("Ords:", [ord(c) for c in context])

# Search for common broken words from user prompt if possible
for word in ["Aten", "Usu"]:
    index = content.find(word)
    if index != -1:
        print(f"--- Inspection of '{word}' ---")
        context = content[index:index+15]
        print("String:", repr(context))
        print("Ords:", [ord(c) for c in context])
