# 14. Input and output files are CSV with a shape from an example

**Decision.** An automation's input files are CSVs whose shape comes from an example the user uploads while editing.
`inputFileFromCsv` in `entrypoints/lib/inputFiles.ts` keeps the file's name and its columns, each keyed in camelCase; the draft stores the shape, not the example's rows.
Once the example parses, the sidebar asks the user to name the file's read function, suggesting `read{Name}InputFile` from the file name (`defaultInputFileFunction`); the function name identifies the file, so reusing one replaces that file's example.
The editor declares the typed function per file, whose rows have one string per column, and the upload inserts a line that calls it after any read lines at the top of the code (`addInputFile` in `entrypoints/lib/modelChanges.ts`).
The upload also wraps every line below the read lines in a loop over the file's rows, and moves the record point to the end of that loop, since an automation given a file almost always does its steps once per row.
A second file's loop wraps the first's, and its row variable gets a name the code does not use yet.
A run asks for the current file when it reaches that call, through the run prompt in the library, and asks again while the chosen file lacks a column.
`writeOutputFile(name, rows)` writes objects as CSV (`writeCsv` in `entrypoints/lib/csv.ts`) and saves it with `chrome.downloads` into the Downloads folder.

**Why.** The data an automation works on changes between runs, but its columns do not, so the example gives the code its types and each run supplies the rows.
Every cell is a string because a CSV carries no types, and guessing them would make the same column a number in one file and a string in the next.

**Cost.** The extension needs the `downloads` permission.
A run cannot finish unattended once it reads a file, because the user must choose the file.
A user who wants the steps to run once, not per row, drags them out of the loop and deletes it.
