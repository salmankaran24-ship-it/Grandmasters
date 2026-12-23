export interface AndroidSourceFile {
  path: string;
  module:
    | 'Root & Gradle'
    | ':app'
    | ':core:chess-engine'
    | ':core:ai-engine'
    | ':feature:board'
    | ':feature:analysis'
    | ':feature:puzzles'
    | ':data:persistence'
    | 'Tests';
  deliverable: number;
  language: 'kotlin' | 'toml' | 'xml' | 'cmake' | 'cpp';
  summary: string;
  code: string;
}
