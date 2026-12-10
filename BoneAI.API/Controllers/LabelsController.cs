using Microsoft.AspNetCore.Mvc;

namespace BoneAI.API.Controllers;

[ApiController]
[Route("api/[controller]")]
[Produces("application/json")]
public class LabelsController : ControllerBase
{
    private readonly string _configuredRootPath;
    private readonly ILogger<LabelsController> _logger;

    private static readonly Dictionary<string, (string SubPath, string Extension, string DisplayName)> FormatMap =
        new(StringComparer.OrdinalIgnoreCase)
        {
            ["yolov5"] = (Path.Combine("yolov5", "labels"), ".txt", "YOLOv5 (.txt)"),
            ["pascalvoc"] = ("pascalvoc", ".xml", "Pascal VOC (.xml)"),
            ["supervisely"] = (Path.Combine("supervisely", "wrist", "ann"), ".json", "Supervisely (.json)")
        };

    public LabelsController(IConfiguration configuration, ILogger<LabelsController> logger)
    {
        _configuredRootPath = configuration["DatasetLabels:RootPath"] ?? string.Empty;
        _logger = logger;
    }

    private string ResolveRootPath(string? requestedRootPath)
    {
        var raw = !string.IsNullOrWhiteSpace(requestedRootPath)
            ? requestedRootPath.Trim()
            : _configuredRootPath.Trim();

        if (string.IsNullOrWhiteSpace(raw))
        {
            return string.Empty;
        }

        try
        {
            return Path.GetFullPath(raw);
        }
        catch
        {
            return string.Empty;
        }
    }

    private static string? ResolveFormatDirectory(string rootPath, string formatKey)
    {
        if (!FormatMap.TryGetValue(formatKey, out var fmt))
        {
            return null;
        }

        // 1. Standard nested GRAZPEDWRI-DX dataset layout
        var nested = Path.Combine(rootPath, fmt.SubPath);
        if (Directory.Exists(nested))
        {
            return nested;
        }

        // 2. Fallback: user selected a flat folder directly containing .txt / .xml / .json files
        if (Directory.Exists(rootPath))
        {
            try
            {
                if (Directory.EnumerateFiles(rootPath, $"*{fmt.Extension}", SearchOption.TopDirectoryOnly).Any())
                {
                    return rootPath;
                }
            }
            catch
            {
                // ignore
            }
        }

        return null;
    }

    /// <summary>
    /// Checks whether a given or configured dataset label folder exists and which formats it contains.
    /// </summary>
    [HttpGet("config")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    public IActionResult GetConfig([FromQuery] string? rootPath)
    {
        var resolved = ResolveRootPath(rootPath);
        var exists = !string.IsNullOrWhiteSpace(resolved) && Directory.Exists(resolved);
        var formats = FormatMap.Select(kvp => new
        {
            key = kvp.Key,
            displayName = kvp.Value.DisplayName,
            extension = kvp.Value.Extension,
            available = exists && ResolveFormatDirectory(resolved, kvp.Key) != null
        }).ToList();

        return Ok(new
        {
            rootPath = resolved,
            exists,
            formats
        });
    }

    /// <summary>
    /// Searches label files in the user-specified or configured dataset folder,
    /// prioritizing exact matches for the selected image name.
    /// </summary>
    [HttpGet("search")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    public IActionResult Search(
        [FromQuery] string? rootPath,
        [FromQuery] string? imageName,
        [FromQuery] string? q,
        [FromQuery] string format = "all",
        [FromQuery] int limit = 30)
    {
        limit = Math.Clamp(limit, 1, 100);
        var resolved = ResolveRootPath(rootPath);

        if (string.IsNullOrWhiteSpace(resolved) || !Directory.Exists(resolved))
        {
            return Ok(new
            {
                rootPath = resolved,
                exists = false,
                baseName = string.Empty,
                exactMatches = Array.Empty<object>(),
                items = Array.Empty<object>()
            });
        }

        var baseName = !string.IsNullOrWhiteSpace(imageName)
            ? StripImageExtension(Path.GetFileName(imageName.Trim()))
            : string.Empty;

        var searchTerm = !string.IsNullOrWhiteSpace(q) ? q.Trim() : baseName;

        var targetFormats = string.Equals(format, "all", StringComparison.OrdinalIgnoreCase)
            ? FormatMap.Keys.ToList()
            : FormatMap.ContainsKey(format)
                ? new List<string> { format.ToLowerInvariant() }
                : FormatMap.Keys.ToList();

        var exactMatches = new List<object>();
        var items = new List<object>();

        // 1. Fast O(1) exact filename lookup when imageName is provided
        if (!string.IsNullOrWhiteSpace(baseName))
        {
            foreach (var fmtKey in targetFormats)
            {
                var (_, ext, displayName) = FormatMap[fmtKey];
                var dir = ResolveFormatDirectory(resolved, fmtKey);
                if (dir == null) continue;

                var candidates = fmtKey == "supervisely"
                    ? new[] { $"{baseName}{ext}", $"{baseName}.png{ext}", $"{baseName}.jpg{ext}" }
                    : new[] { $"{baseName}{ext}" };

                foreach (var candidateName in candidates)
                {
                    var fullPath = Path.Combine(dir, candidateName);
                    if (System.IO.File.Exists(fullPath))
                    {
                        var fi = new FileInfo(fullPath);
                        exactMatches.Add(new
                        {
                            format = fmtKey,
                            formatDisplay = displayName,
                            fileName = fi.Name,
                            sizeBytes = fi.Length,
                            isExactMatch = true
                        });
                        break;
                    }
                }
            }
        }

        // 2. Filtered directory enumeration matching searchTerm
        var perFormatLimit = Math.Max(10, limit / Math.Max(1, targetFormats.Count));
        foreach (var fmtKey in targetFormats)
        {
            var (_, ext, displayName) = FormatMap[fmtKey];
            var dir = ResolveFormatDirectory(resolved, fmtKey);
            if (dir == null) continue;

            try
            {
                var pattern = !string.IsNullOrWhiteSpace(searchTerm)
                    ? $"*{SanitizeSearchPattern(searchTerm)}*{ext}"
                    : $"*{ext}";

                var matchedFiles = Directory.EnumerateFiles(dir, pattern, SearchOption.TopDirectoryOnly)
                    .Take(perFormatLimit);

                foreach (var filePath in matchedFiles)
                {
                    var fi = new FileInfo(filePath);
                    var isExact = !string.IsNullOrWhiteSpace(baseName) &&
                                  StripImageExtension(fi.Name).Equals(baseName, StringComparison.OrdinalIgnoreCase);

                    items.Add(new
                    {
                        format = fmtKey,
                        formatDisplay = displayName,
                        fileName = fi.Name,
                        sizeBytes = fi.Length,
                        isExactMatch = isExact
                    });
                }
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex, "Error enumerating label directory {Dir}", dir);
            }
        }

        return Ok(new
        {
            rootPath = resolved,
            exists = true,
            baseName,
            searchTerm,
            exactMatches,
            items = items.Take(limit).ToList()
        });
    }

    /// <summary>
    /// Reads the raw text content of a specific label file from the user-specified or configured dataset folder.
    /// </summary>
    [HttpGet("content")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> GetContent(
        [FromQuery] string? rootPath,
        [FromQuery] string format,
        [FromQuery] string fileName,
        CancellationToken cancellationToken)
    {
        var resolved = ResolveRootPath(rootPath);
        if (string.IsNullOrWhiteSpace(resolved) || !Directory.Exists(resolved))
        {
            return BadRequest(new { message = "Dataset label folder is not configured or does not exist." });
        }

        if (string.IsNullOrWhiteSpace(format) || !FormatMap.ContainsKey(format.Trim()))
        {
            return BadRequest(new { message = "Unsupported label format. Allowed: yolov5, pascalvoc, supervisely." });
        }

        if (string.IsNullOrWhiteSpace(fileName))
        {
            return BadRequest(new { message = "fileName is required." });
        }

        var safeFileName = Path.GetFileName(fileName.Trim());
        if (safeFileName != fileName.Trim() || safeFileName.Contains(".."))
        {
            return BadRequest(new { message = "Invalid fileName." });
        }

        var dir = ResolveFormatDirectory(resolved, format.Trim());
        if (dir == null)
        {
            return NotFound(new { message = $"Format directory for '{format}' was not found inside '{resolved}'." });
        }

        var fullDir = Path.GetFullPath(dir);
        var fullPath = Path.GetFullPath(Path.Combine(fullDir, safeFileName));
        if (!fullPath.StartsWith(fullDir, StringComparison.OrdinalIgnoreCase))
        {
            return BadRequest(new { message = "Access denied outside dataset label directory." });
        }

        if (!System.IO.File.Exists(fullPath))
        {
            return NotFound(new { message = $"Label file '{safeFileName}' was not found in '{format}'." });
        }

        var content = await System.IO.File.ReadAllTextAsync(fullPath, cancellationToken);
        return Ok(new
        {
            format = format.Trim().ToLowerInvariant(),
            fileName = safeFileName,
            content
        });
    }

    private static string StripImageExtension(string name)
    {
        var result = name;
        string[] exts = { ".png.json", ".jpg.json", ".jpeg.json", ".png", ".jpg", ".jpeg", ".txt", ".xml", ".json" };
        foreach (var ext in exts)
        {
            if (result.EndsWith(ext, StringComparison.OrdinalIgnoreCase))
            {
                result = result[..^ext.Length];
                break;
            }
        }
        return result;
    }

    private static string SanitizeSearchPattern(string input)
    {
        var invalid = Path.GetInvalidFileNameChars();
        return new string(input.Where(c => !invalid.Contains(c) && c != '*' && c != '?').ToArray());
    }
}
