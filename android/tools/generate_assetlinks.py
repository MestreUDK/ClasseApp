"""Gera somente a associação pública, a partir de apksigner verify --print-certs."""
import argparse
import json
import re
from pathlib import Path

PACKAGE = 'com.mestreudk.classeapp'


def gerar_assetlinks(relatorio: str, package: str = PACKAGE) -> list:
    digests = re.findall(
        r'^Signer #(\d+) certificate SHA-256 digest:\s*([0-9A-Fa-f]{64})\s*$',
        relatorio, flags=re.MULTILINE,
    )
    if len(digests) != 1 or digests[0][0] != '1':
        raise ValueError('Esperado exatamente um certificado de assinatura SHA-256.')
    hex_digest = digests[0][1].upper()
    fp = ':'.join(hex_digest[i:i + 2] for i in range(0, 64, 2))
    return [{
        'relation': ['delegate_permission/common.handle_all_urls'],
        'target': {
            'namespace': 'android_app',
            'package_name': package,
            'sha256_cert_fingerprints': [fp]
        }
    }]


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('cert_report', type=Path)
    parser.add_argument('output', type=Path)
    args = parser.parse_args()
    data = gerar_assetlinks(args.cert_report.read_text(encoding='utf-8'))
    args.output.write_text(json.dumps(data, indent=2) + '\n', encoding='utf-8')
    print('Digital Asset Links gerado a partir do certificado público do APK.')


if __name__ == '__main__':
    main()
