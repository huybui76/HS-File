$ErrorActionPreference = 'Stop'
$src = $env:HS_OFFICE_INPUT
$out = $env:HS_OFFICE_PDF
$ppt = $src -match '\.pptx?$'
$office = $null
$doc = $null
try {
    if ($ppt) {
        $office = New-Object -ComObject PowerPoint.Application
    } else {
        $office = New-Object -ComObject Word.Application
        $office.DisplayAlerts = 0
    }
    $security = $office.AutomationSecurity
    try {
        $office.AutomationSecurity = 3
        if ($ppt) {
            # Read-only, untitled copy, no window. Never close a user's presentation.
            $doc = $office.Presentations.Open($src, -1, -1, 0)
        } else {
            $doc = $office.Documents.Open($src, $false, $true, $false)
        }
    } finally {
        $office.AutomationSecurity = $security
    }
    if ($ppt) {
        $doc.SaveAs($out, 32)
    } else {
        $doc.ExportAsFixedFormat($out, 17)
    }
} finally {
    if ($null -ne $doc) {
        if ($ppt) { $doc.Close() } else { $doc.Close(0) }
        [void][Runtime.InteropServices.Marshal]::ReleaseComObject($doc)
    }
    if ($null -ne $office) {
        if (!$ppt) { $office.Quit(0) }
        [void][Runtime.InteropServices.Marshal]::ReleaseComObject($office)
    }
}
