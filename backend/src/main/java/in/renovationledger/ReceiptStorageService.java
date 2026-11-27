package in.renovationledger;

import java.io.IOException;
import java.net.URI;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.nio.file.StandardCopyOption;
import java.util.regex.Pattern;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;
import software.amazon.awssdk.auth.credentials.AwsBasicCredentials;
import software.amazon.awssdk.auth.credentials.StaticCredentialsProvider;
import software.amazon.awssdk.core.ResponseBytes;
import software.amazon.awssdk.core.sync.RequestBody;
import software.amazon.awssdk.regions.Region;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.S3Configuration;
import software.amazon.awssdk.services.s3.model.GetObjectRequest;
import software.amazon.awssdk.services.s3.model.GetObjectResponse;
import software.amazon.awssdk.services.s3.model.PutObjectRequest;
import software.amazon.awssdk.services.s3.model.S3Exception;
import jakarta.annotation.PreDestroy;

@Service
public class ReceiptStorageService {
  private static final Pattern SAFE_NAME = Pattern.compile("[a-zA-Z0-9._-]+");

  private final Path uploadPath;
  private final String bucket;
  private final S3Client s3;

  public ReceiptStorageService(
      @Value("${app.receipt-storage:local}") String storageType,
      @Value("${app.upload-dir:uploads}") String uploadDir,
      @Value("${app.s3.bucket:}") String bucket,
      @Value("${app.s3.region:}") String region,
      @Value("${app.s3.endpoint:}") String endpoint,
      @Value("${AWS_ACCESS_KEY_ID:}") String accessKey,
      @Value("${AWS_SECRET_ACCESS_KEY:}") String secretKey,
      @Value("${app.production:false}") boolean production) throws IOException {
    this.uploadPath = Paths.get(uploadDir).toAbsolutePath().normalize();
    this.bucket = bucket;
    if (production && !"s3".equalsIgnoreCase(storageType)) {
      throw new IllegalStateException("Production receipt storage must use S3");
    }
    if ("local".equalsIgnoreCase(storageType)) {
      Files.createDirectories(uploadPath);
      this.s3 = null;
    } else if ("s3".equalsIgnoreCase(storageType)) {
      if (bucket.isBlank() || region.isBlank() || accessKey.isBlank() || secretKey.isBlank()) {
        throw new IllegalStateException("S3 receipt storage requires bucket, region, access key, and secret key");
      }
      var builder = S3Client.builder()
          .region(Region.of(region))
          .credentialsProvider(StaticCredentialsProvider.create(AwsBasicCredentials.create(accessKey, secretKey)));
      if (!endpoint.isBlank()) {
        builder.endpointOverride(URI.create(endpoint))
            .serviceConfiguration(S3Configuration.builder().pathStyleAccessEnabled(true).build());
      }
      this.s3 = builder.build();
    } else {
      throw new IllegalStateException("RECEIPT_STORAGE must be either local or s3");
    }
  }

  public void store(String name, MultipartFile file) throws IOException {
    String safeName = requireSafeName(name);
    String contentType = file.getContentType() == null ? "application/octet-stream" : file.getContentType();
    if (s3 == null) {
      Files.copy(file.getInputStream(), localPath(safeName), StandardCopyOption.REPLACE_EXISTING);
      return;
    }
    s3.putObject(PutObjectRequest.builder().bucket(bucket).key(safeName).contentType(contentType).build(),
        RequestBody.fromInputStream(file.getInputStream(), file.getSize()));
  }

  public StoredReceipt load(String name) throws IOException {
    String safeName = requireSafeName(name);
    if (s3 == null) {
      Path path = localPath(safeName);
      if (!Files.exists(path)) return null;
      String contentType = Files.probeContentType(path);
      return new StoredReceipt(Files.readAllBytes(path),
          contentType == null ? "application/octet-stream" : contentType);
    }
    try {
      ResponseBytes<GetObjectResponse> object = s3.getObjectAsBytes(
          GetObjectRequest.builder().bucket(bucket).key(safeName).build());
      String contentType = object.response().contentType();
      return new StoredReceipt(object.asByteArray(),
          contentType == null ? "application/octet-stream" : contentType);
    } catch (S3Exception exception) {
      if (exception.statusCode() == 404) return null;
      throw exception;
    }
  }

  @PreDestroy
  public void close() {
    if (s3 != null) s3.close();
  }

  private Path localPath(String name) {
    Path path = uploadPath.resolve(name).normalize();
    if (!path.startsWith(uploadPath)) throw new IllegalArgumentException("Invalid receipt filename");
    return path;
  }

  private static String requireSafeName(String name) {
    if (name == null || name.equals(".") || name.equals("..") || !SAFE_NAME.matcher(name).matches()) {
      throw new IllegalArgumentException("Invalid receipt filename");
    }
    return name;
  }

  public record StoredReceipt(byte[] content, String contentType) {}
}
