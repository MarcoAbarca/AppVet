package cl.appvet.mobile;

import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.system.Os;
import android.util.Base64;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import java.util.Arrays;

import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

@CapacitorPlugin(name = "OfflineVault")
public class OfflineVaultPlugin extends Plugin {
    private static final String KEY_ALIAS = "appvet_mobile_offline_v1";
    private static final String FILE_NAME = "mobile-offline-vault.bin";
    private static final String PHOTOS_DIRECTORY = "pending-photos";
    private static final int IV_LENGTH = 12;
    private static final int TAG_LENGTH_BITS = 128;
    private static final int MAX_VAULT_BYTES = 25 * 1024 * 1024;
    private static final int MAX_PHOTO_BYTES = 10 * 1024 * 1024;

    @PluginMethod
    public void read(PluginCall call) {
        try {
            File vaultFile = getVaultFile();
            JSObject result = new JSObject();
            if (!vaultFile.exists()) {
                result.put("value", (String) null);
                call.resolve(result);
                return;
            }

            String value = new String(decrypt(readBytes(vaultFile)), StandardCharsets.UTF_8);
            result.put("value", value);
            call.resolve(result);
        } catch (Exception error) {
            call.reject("No se pudo abrir el almacenamiento offline cifrado; los datos locales se conservaron.", error);
        }
    }

    @PluginMethod
    public void write(PluginCall call) {
        String value = call.getString("value");
        if (value == null) {
            call.reject("Faltan los datos para guardar en el almacenamiento offline.");
            return;
        }

        try {
            byte[] plaintext = value.getBytes(StandardCharsets.UTF_8);
            if (plaintext.length > MAX_VAULT_BYTES) {
                call.reject("El almacenamiento offline superó el límite permitido.");
                return;
            }

            File vaultFile = getVaultFile();
            writeEncryptedFile(vaultFile, plaintext);
            call.resolve();
        } catch (Exception error) {
            call.reject("No se pudo guardar el almacenamiento offline cifrado.", error);
        }
    }

    @PluginMethod
    public void writePhoto(PluginCall call) {
        String operationId = call.getString("operationId");
        String base64 = call.getString("base64");
        if (!isOperationId(operationId) || base64 == null) {
            call.reject("Faltan datos válidos para guardar la foto offline.");
            return;
        }

        try {
            byte[] photo = Base64.decode(base64, Base64.DEFAULT);
            if (photo.length == 0 || photo.length > MAX_PHOTO_BYTES) {
                call.reject("La foto offline está vacía o supera el límite de 10 MB.");
                return;
            }
            writeEncryptedFile(getPhotoFile(operationId), photo);
            call.resolve();
        } catch (Exception error) {
            call.reject("No se pudo guardar la foto offline cifrada.", error);
        }
    }

    @PluginMethod
    public void readPhoto(PluginCall call) {
        String operationId = call.getString("operationId");
        if (!isOperationId(operationId)) {
            call.reject("Identificador de foto offline inválido.");
            return;
        }

        try {
            File photoFile = getPhotoFile(operationId);
            JSObject result = new JSObject();
            if (!photoFile.exists()) {
                result.put("base64", (String) null);
            } else {
                result.put("base64", Base64.encodeToString(decrypt(readBytes(photoFile)), Base64.NO_WRAP));
            }
            call.resolve(result);
        } catch (Exception error) {
            call.reject("No se pudo leer la foto offline cifrada.", error);
        }
    }

    @PluginMethod
    public void deletePhoto(PluginCall call) {
        String operationId = call.getString("operationId");
        if (!isOperationId(operationId)) {
            call.reject("Identificador de foto offline inválido.");
            return;
        }

        File photoFile = getPhotoFile(operationId);
        if (photoFile.exists() && !photoFile.delete()) {
            call.reject("No se pudo limpiar la foto offline sincronizada.");
            return;
        }
        call.resolve();
    }

    @PluginMethod
    public void clear(PluginCall call) {
        try {
            File vaultFile = getVaultFile();
            if (vaultFile.exists() && !vaultFile.delete()) {
                throw new IllegalStateException("No se pudo eliminar el archivo offline.");
            }
            File photosDirectory = getPhotosDirectory();
            File[] photoFiles = photosDirectory.listFiles();
            if (photoFiles != null) {
                for (File photoFile : photoFiles) {
                    if (!photoFile.delete()) {
                        throw new IllegalStateException("No se pudo limpiar una foto offline.");
                    }
                }
            }
            KeyStore keyStore = KeyStore.getInstance("AndroidKeyStore");
            keyStore.load(null);
            if (keyStore.containsAlias(KEY_ALIAS)) {
                keyStore.deleteEntry(KEY_ALIAS);
            }
            call.resolve();
        } catch (Exception error) {
            call.reject("No se pudo limpiar el almacenamiento offline.", error);
        }
    }

    private File getVaultFile() {
        return new File(getContext().getFilesDir(), FILE_NAME);
    }

    private File getPhotosDirectory() {
        File directory = new File(getContext().getFilesDir(), PHOTOS_DIRECTORY);
        if (!directory.exists() && !directory.mkdirs()) {
            throw new IllegalStateException("No se pudo preparar el almacenamiento de fotos offline.");
        }
        return directory;
    }

    private File getPhotoFile(String operationId) {
        if (!isOperationId(operationId)) {
            throw new IllegalArgumentException("Identificador de foto offline inválido.");
        }
        return new File(getPhotosDirectory(), operationId + ".bin");
    }

    private boolean isOperationId(String value) {
        return value != null && value.matches("(?i)[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}");
    }

    private void writeEncryptedFile(File targetFile, byte[] plaintext) throws Exception {
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.ENCRYPT_MODE, getOrCreateKey());
        byte[] iv = cipher.getIV();
        if (iv.length != IV_LENGTH) {
            throw new IllegalStateException("El cifrado local produjo un vector de inicialización inválido.");
        }
        byte[] encrypted = cipher.doFinal(plaintext);
        byte[] stored = new byte[iv.length + encrypted.length];
        System.arraycopy(iv, 0, stored, 0, iv.length);
        System.arraycopy(encrypted, 0, stored, iv.length, encrypted.length);

        File temporaryFile = new File(targetFile.getParentFile(), targetFile.getName() + ".tmp");
        try {
            try (FileOutputStream output = new FileOutputStream(temporaryFile)) {
                output.write(stored);
                output.getFD().sync();
            }
            Os.rename(temporaryFile.getAbsolutePath(), targetFile.getAbsolutePath());
        } catch (Exception error) {
            if (temporaryFile.exists() && !temporaryFile.delete()) {
                error.addSuppressed(new IllegalStateException("No se pudo limpiar el archivo temporal cifrado."));
            }
            throw error;
        }
    }

    private byte[] decrypt(byte[] stored) throws Exception {
        if (stored.length <= IV_LENGTH) {
            throw new IllegalStateException("El archivo local está incompleto.");
        }
        byte[] iv = Arrays.copyOfRange(stored, 0, IV_LENGTH);
        byte[] encrypted = Arrays.copyOfRange(stored, IV_LENGTH, stored.length);
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.DECRYPT_MODE, getOrCreateKey(), new GCMParameterSpec(TAG_LENGTH_BITS, iv));
        return cipher.doFinal(encrypted);
    }

    private byte[] readBytes(File file) throws Exception {
        try (FileInputStream input = new FileInputStream(file);
             ByteArrayOutputStream output = new ByteArrayOutputStream()) {
            byte[] buffer = new byte[8192];
            int count;
            while ((count = input.read(buffer)) != -1) {
                output.write(buffer, 0, count);
                if (output.size() > MAX_VAULT_BYTES + 1024) {
                    throw new IllegalStateException("El almacenamiento offline superó el límite permitido.");
                }
            }
            return output.toByteArray();
        }
    }

    private SecretKey getOrCreateKey() throws Exception {
        KeyStore keyStore = KeyStore.getInstance("AndroidKeyStore");
        keyStore.load(null);
        if (keyStore.containsAlias(KEY_ALIAS)) {
            return (SecretKey) keyStore.getKey(KEY_ALIAS, null);
        }

        KeyGenerator generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
        KeyGenParameterSpec specification = new KeyGenParameterSpec.Builder(
            KEY_ALIAS,
            KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT
        )
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setRandomizedEncryptionRequired(true)
            .setKeySize(256)
            .build();
        generator.init(specification);
        return generator.generateKey();
    }
}
