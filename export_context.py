import os
import re

IGNORE_DIRS = {'node_modules', '.git', '__pycache__', 'dist', 'build', '.next', 'venv'}
ALLOWED_EXTENSIONS = {'.ts', '.tsx', '.js', '.jsx', '.json', '.prisma', '.sql', '.py'}

def extract_mermaid_from_prisma(content):
    """Extrai modelos Prisma para formato Mermaid ER Diagram"""
    models = re.findall(r'model\s+(\w+)\s+{([\s\S]*?)}', content)
    mermaid = ["erDiagram"]
    for name, body in models:
        mermaid.append(f"    {name} {{")
        # Captura campos básicos (ignora relações complexas para simplificar)
        fields = re.findall(r'^\s+(\w+)\s+(\w+)', body, re.MULTILINE)
        for f_name, f_type in fields:
            if f_type not in ['model', '@id', '@default']:
                mermaid.append(f"        {f_type} {f_name}")
        mermaid.append("    }")
    return "\n".join(mermaid)

def export_project_context(output_file="project_context_for_claude.txt"):
    project_root = os.getcwd()
    database_schemas = []
    
    with open(output_file, 'w', encoding='utf-8') as out:
        out.write(f"ESTRUTURA DO PROJETO: {os.path.basename(project_root)}\n")
        out.write("="*50 + "\n\n")
        
        for root, dirs, files in os.walk(project_root):
            dirs[:] = [d for d in dirs if d not in IGNORE_DIRS]
            for file in files:
                if not any(file.endswith(ext) for ext in ALLOWED_EXTENSIONS) or file == 'export_context.py':
                    continue
                
                file_path = os.path.join(root, file)
                rel_path = os.path.relpath(file_path, project_root)
                
                try:
                    with open(file_path, 'r', encoding='utf-8') as f:
                        content = f.read()
                        out.write(f"--- ARQUIVO: {rel_path} ---\n{content}\n\n")
                        
                        # Se for um arquivo de schema, guarda para o diagrama
                        if file.endswith('.prisma'):
                            database_schemas.append(extract_mermaid_from_prisma(content))
                except: pass

        # Adiciona o Diagrama Visual ao final para o Claude
        if database_schemas:
            out.write("\n" + "="*50 + "\n")
            out.write("DIAGRAMA ENTIDADE-RELACIONAMENTO (MERMAID)\n")
            out.write("="*50 + "\n")
            for schema in database_schemas:
                out.write(f"\n```mermaid\n{schema}\n```\n")

    print(f"Contexto e Diagrama exportados para: {output_file}")

if __name__ == "__main__":
    export_project_context()